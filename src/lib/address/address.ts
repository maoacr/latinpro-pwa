import { z } from "zod";

/*
 * Colombian postal address in parts, so everybody writes it the same way and a map can find
 * it later: kind of road, number and letter; number and letter of the crossing road; plate;
 * and where the home is (house, residential complex or building).
 *
 * "Letra" also takes "Bis" and the quadrant ("Sur", "Este", "Norte", "Oeste"), which are part
 * of the official nomenclature. An address without nomenclature (vereda, manzana and casa,
 * kilometer of a road) is written whole with the kind "other".
 */

export const ROAD_TYPE_LABEL = {
  calle: "Calle",
  carrera: "Carrera",
  avenida: "Avenida",
  diagonal: "Diagonal",
  transversal: "Transversal",
  avenida_calle: "Avenida Calle",
  avenida_carrera: "Avenida Carrera",
  circular: "Circular",
  autopista: "Autopista",
  other: "Otra (vereda, manzana, vía)",
} as const;
export type RoadType = keyof typeof ROAD_TYPE_LABEL;
export const ROAD_TYPES = Object.keys(ROAD_TYPE_LABEL) as [RoadType, ...RoadType[]];

/** Roads that may have a name in place of a number ("Avenida Las Palmas"). */
const NAMED_ROADS: ReadonlySet<string> = new Set(["avenida", "autopista"]);
export const isNamedRoad = (roadType: string) => NAMED_ROADS.has(roadType);

export const PLACE_TYPE_LABEL = {
  house: "Casa",
  complex: "Conjunto residencial",
  building: "Edificio",
} as const;
export type PlaceType = keyof typeof PLACE_TYPE_LABEL;
export const PLACE_TYPES = Object.keys(PLACE_TYPE_LABEL) as [PlaceType, ...PlaceType[]];

export type AddressField =
  | "roadType"
  | "roadNumber"
  | "roadSuffix"
  | "crossNumber"
  | "crossSuffix"
  | "plate"
  | "addressOther"
  | "placeType"
  | "placeName"
  | "tower"
  | "floor"
  | "unit"
  | "addressDetail";

/** Raw values of the form. */
export type AddressValues = Record<AddressField, string>;

/** Validated address: a part that does not apply is null. */
export type Address = {
  roadType: RoadType;
  placeType: PlaceType | null;
} & Record<Exclude<AddressField, "roadType" | "placeType">, string | null>;

export const EMPTY_ADDRESS: AddressValues = {
  roadType: "",
  roadNumber: "",
  roadSuffix: "",
  crossNumber: "",
  crossSuffix: "",
  plate: "",
  addressOther: "",
  placeType: "",
  placeName: "",
  tower: "",
  floor: "",
  unit: "",
  addressDetail: "",
};

export const ADDRESS_FIELDS = Object.keys(EMPTY_ADDRESS) as AddressField[];

export const ADDRESS_MESSAGES = {
  roadTypeRequired: "Elige el tipo de vía.",
  roadNumberRequired: "Escribe el número de la vía.",
  crossNumberRequired: "Escribe el número que sigue al #.",
  plateRequired: "Escribe el número que sigue al guion.",
  numberOnly: "Escribe solo el número. La letra va en su campo.",
  plateOnly: "Escribe solo el número de la placa.",
  suffixInvalid: "Escribe una letra, Bis, Sur, Este, Norte u Oeste.",
  otherRequired: "Escribe la dirección.",
  placeTypeRequired: "Elige el tipo de vivienda.",
  complexNameRequired: "Escribe el nombre del conjunto.",
  unitRequired: "Escribe la casa o el apartamento.",
  tooLong: (max: number) => `Escribe máximo ${max} caracteres.`,
} as const;

/** One or two letters, "Bis" with its own letter, and the quadrant: every part is optional. */
const SUFFIX = /^(?:([A-Z]{1,2})(?=BIS|\s|$))?\s*(?:(BIS)(?:\s+([A-Z])(?=\s|$))?)?\s*(SUR|ESTE|NORTE|OESTE)?$/;

const capitalize = (word: string) => word[0] + word.slice(1).toLowerCase();

type Suffix = { letter: string; quadrant: string };

/** "a bis sur" as its letter ("A Bis") and its quadrant ("Sur"); null when it is not one. */
export function parseSuffix(value: string): Suffix | null {
  const match = SUFFIX.exec(value.trim().toUpperCase());
  if (!match) return null;
  const [, letter, bis, bisLetter, quadrant] = match;
  return {
    letter: [letter, bis && capitalize(bis), bisLetter].filter(Boolean).join(" "),
    quadrant: quadrant ? capitalize(quadrant) : "",
  };
}

/** Number with its letter next to it: "7A Bis", "26 Bis". */
function numbered(number: string, letter: string) {
  if (!letter) return number;
  return /^\d+$/.test(number) && !letter.startsWith("Bis") ? `${number}${letter}` : `${number} ${letter}`;
}

function formatRoad(address: Address): string {
  if (address.roadType === "other") return address.addressOther ?? "";
  const road = parseSuffix(address.roadSuffix ?? "") ?? { letter: "", quadrant: "" };
  const cross = parseSuffix(address.crossSuffix ?? "") ?? { letter: "", quadrant: "" };
  const main = [ROAD_TYPE_LABEL[address.roadType], numbered(address.roadNumber ?? "", road.letter), road.quadrant];
  const nomenclature = ["#", numbered(address.crossNumber ?? "", cross.letter), "-", address.plate, cross.quadrant];
  return [...main, ...nomenclature].filter(Boolean).join(" ");
}

/** "Torre" + "3" is "Torre 3", and "Torre 3" stays as written. */
function labeled(label: string, value: string | null) {
  if (!value) return null;
  return /^\d+[a-z]?$/i.test(value) || value.length === 1 ? `${label} ${value}` : value;
}

const UNIT_LABEL: Record<PlaceType, string> = {
  house: "Apto",
  complex: "Casa o apto",
  building: "Apto",
};

/** The whole address on one line, the way it is written on an envelope. */
export function formatAddress(address: Address): string {
  const placeName =
    address.placeName && address.placeType === "building" && !/^edificio\b/i.test(address.placeName)
      ? `Edificio ${address.placeName}`
      : address.placeName && address.placeType === "complex" && !/^(conjunto|condominio|urbanización)\b/i.test(address.placeName)
        ? `Conjunto ${address.placeName}`
        : address.placeName;
  return [
    formatRoad(address),
    placeName,
    labeled("Torre", address.tower),
    labeled("Piso", address.floor),
    address.placeType ? labeled(UNIT_LABEL[address.placeType], address.unit) : null,
    address.addressDetail,
  ]
    .filter(Boolean)
    .join(", ");
}

const text = (max: number) =>
  z
    .string()
    .optional()
    .transform((value) => (value ?? "").trim().replace(/\s+/g, " "))
    .refine((value) => value.length <= max, { error: ADDRESS_MESSAGES.tooLong(max) });

const suffix = text(20).refine((value) => parseSuffix(value) !== null, { error: ADDRESS_MESSAGES.suffixInvalid });

/** Zod shape of the raw address fields, to spread into the form that asks for it. */
export const addressShape = {
  roadType: z.enum(ROAD_TYPES, { error: ADDRESS_MESSAGES.roadTypeRequired }),
  roadNumber: text(60),
  roadSuffix: suffix,
  crossNumber: text(4),
  crossSuffix: suffix,
  plate: text(4),
  addressOther: text(200),
  placeType: z.union([z.literal(""), z.enum(PLACE_TYPES)], { error: ADDRESS_MESSAGES.placeTypeRequired }).default(""),
  placeName: text(80),
  tower: text(30),
  floor: text(20),
  unit: text(30),
  addressDetail: text(120),
};

type RawAddress = z.output<z.ZodObject<typeof addressShape>>;

/** Rules that depend on the kind of road and of home: one message per field. */
export function addressProblems(raw: RawAddress): Partial<Record<AddressField, string>> {
  if (raw.roadType === "other") return raw.addressOther ? {} : { addressOther: ADDRESS_MESSAGES.otherRequired };

  const problems: Partial<Record<AddressField, string>> = {};
  const number = (field: "roadNumber" | "crossNumber" | "plate", missing: string, wrong: string) => {
    if (!raw[field]) problems[field] = missing;
    else if (!/^\d{1,4}$/.test(raw[field])) problems[field] = wrong;
  };
  if (isNamedRoad(raw.roadType)) {
    if (!raw.roadNumber) problems.roadNumber = ADDRESS_MESSAGES.roadNumberRequired;
  } else {
    number("roadNumber", ADDRESS_MESSAGES.roadNumberRequired, ADDRESS_MESSAGES.numberOnly);
  }
  number("crossNumber", ADDRESS_MESSAGES.crossNumberRequired, ADDRESS_MESSAGES.numberOnly);
  number("plate", ADDRESS_MESSAGES.plateRequired, ADDRESS_MESSAGES.plateOnly);

  if (!raw.placeType) problems.placeType = ADDRESS_MESSAGES.placeTypeRequired;
  if (raw.placeType === "complex" && !raw.placeName) problems.placeName = ADDRESS_MESSAGES.complexNameRequired;
  if ((raw.placeType === "complex" || raw.placeType === "building") && !raw.unit) {
    problems.unit = ADDRESS_MESSAGES.unitRequired;
  }
  return problems;
}

/** The parts that apply to this address; what was left in a hidden field is dropped. */
export function toAddress(raw: RawAddress): Address {
  const orNull = (value: string) => value || null;
  const none = Object.fromEntries(ADDRESS_FIELDS.map((field) => [field, null])) as Record<AddressField, null>;
  if (raw.roadType === "other") return { ...none, roadType: "other", addressOther: orNull(raw.addressOther) };

  const normalized = (value: string) => {
    const parsed = parseSuffix(value);
    return parsed ? orNull([parsed.letter, parsed.quadrant].filter(Boolean).join(" ")) : null;
  };
  const inside = raw.placeType === "complex" || raw.placeType === "building";
  return {
    roadType: raw.roadType,
    roadNumber: orNull(raw.roadNumber),
    roadSuffix: normalized(raw.roadSuffix),
    crossNumber: orNull(raw.crossNumber),
    crossSuffix: normalized(raw.crossSuffix),
    plate: orNull(raw.plate),
    addressOther: null,
    placeType: raw.placeType || null,
    placeName: inside ? orNull(raw.placeName) : null,
    tower: inside ? orNull(raw.tower) : null,
    floor: orNull(raw.floor),
    unit: orNull(raw.unit),
    addressDetail: orNull(raw.addressDetail),
  };
}

/** "Carrera 7A # 12B - 30" while it is being written; null until the road is complete. */
export function addressPreview(values: AddressValues): string | null {
  const parsed = z.object(addressShape).safeParse(values);
  if (!parsed.success) return null;
  const problems = addressProblems(parsed.data);
  const road: AddressField[] = ["roadNumber", "crossNumber", "plate", "addressOther"];
  return road.some((field) => problems[field]) ? null : formatAddress(toAddress(parsed.data));
}
