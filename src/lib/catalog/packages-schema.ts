import { z } from "zod";

import { LEVELS, MODALITIES, MODALITY_LABEL, type Modality } from "@/lib/athletes/schema";

/*
 * Package form (S12; ADR-0009, ADR-0011, ADR-0036).
 *
 * A package grants X classes per month for one discipline and modality: competitive
 * needs a level 1-5, recreational has none (ADR-0009). The price is whole Colombian
 * pesos (ADR-0011), so cents and thousand separators are refused instead of silently
 * rounded — a package priced "180.000" is 180 pesos to the parser and a month of
 * wrong charges to the academy.
 *
 * The design's "Modalidad · Gimnasia artística" select is the DISCIPLINE
 * (odd/design/phase1-design-review.md §278); the ADR wins, so discipline, modality and
 * level are three separate fields.
 *
 * Shared by the client form (inline validation) and the server action (the source of
 * truth).
 */

export { MODALITIES, MODALITY_LABEL, LEVELS };
export type { Modality };

export const PACKAGE_MESSAGES = {
  nameRequired: "Escribe el nombre del paquete.",
  nameTooLong: "Escribe máximo 60 caracteres.",
  disciplineRequired: "Elige la disciplina.",
  disciplineInactive: "Elige una disciplina activa.",
  modalityRequired: "Elige la modalidad.",
  levelRequired: "Elige el nivel.",
  classesRequired: "Escribe las clases por mes.",
  classesInteger: "Escribe solo números enteros.",
  classesPositive: "Las clases por mes deben ser más de 0.",
  priceRequired: "Escribe el precio en COP.",
  priceInteger: "Escribe el precio sin puntos ni decimales.",
  // Designed text of "Admin · … · paquete editar".
  pricePositive: "El precio debe ser mayor a $0.",
  notFound: "Este paquete ya no existe.",
} as const;

/** Raw values of the form: strings from the inputs, boolean from the switch. */
export type PackageFormValues = {
  name: string;
  disciplineId: string;
  modality: string;
  level: string;
  classesPerMonth: string;
  priceCop: string;
  active: boolean;
};

export type PackageInput = {
  name: string;
  disciplineId: string;
  modality: Modality;
  level: number | null;
  classesPerMonth: number;
  priceCop: number;
  active: boolean;
};

const MAX_NAME = 60;

/** Whole digits only: "180.000" and "180000.50" are typos, not 180000. */
function wholeNumber(field: "classes" | "price") {
  const messages =
    field === "classes"
      ? {
          required: PACKAGE_MESSAGES.classesRequired,
          integer: PACKAGE_MESSAGES.classesInteger,
          positive: PACKAGE_MESSAGES.classesPositive,
        }
      : {
          required: PACKAGE_MESSAGES.priceRequired,
          integer: PACKAGE_MESSAGES.priceInteger,
          positive: PACKAGE_MESSAGES.pricePositive,
        };

  return z
    .string()
    .transform((raw) => raw.trim())
    .superRefine((raw, ctx) => {
      if (raw === "") ctx.addIssue({ code: "custom", message: messages.required });
      else if (!/^-?\d+$/.test(raw)) ctx.addIssue({ code: "custom", message: messages.integer });
      else if (Number(raw) <= 0) ctx.addIssue({ code: "custom", message: messages.positive });
    })
    .transform(Number);
}

const baseSchema = z.object({
  name: z
    .string()
    .transform((raw) => raw.trim().replace(/\s+/g, " "))
    .superRefine((name, ctx) => {
      if (name === "") ctx.addIssue({ code: "custom", message: PACKAGE_MESSAGES.nameRequired });
      else if (name.length > MAX_NAME)
        ctx.addIssue({ code: "custom", message: PACKAGE_MESSAGES.nameTooLong });
    }),
  disciplineId: z.string().uuid(PACKAGE_MESSAGES.disciplineRequired),
  modality: z.enum(MODALITIES, { message: PACKAGE_MESSAGES.modalityRequired }),
  level: z.string(),
  classesPerMonth: wholeNumber("classes"),
  priceCop: wholeNumber("price"),
  active: z.boolean(),
});

/**
 * The level belongs to the modality: competitive requires 1-5 and recreational stores
 * none, whatever the select still held when the admin switched modality.
 */
const packageSchema = baseSchema.transform((parsed, ctx): PackageInput => {
  if (parsed.modality === "recreational") return { ...parsed, level: null };

  const level = Number(parsed.level);
  if (!parsed.level.trim() || !LEVELS.includes(level as (typeof LEVELS)[number])) {
    ctx.addIssue({ code: "custom", path: ["level"], message: PACKAGE_MESSAGES.levelRequired });
    return z.NEVER;
  }
  return { ...parsed, level };
});

export function parsePackageForm(values: PackageFormValues) {
  return packageSchema.safeParse(values);
}

/** First message per field, for the inline errors of the form. */
export function packageFieldErrors(error: z.ZodError): Partial<Record<string, string>> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? "");
    if (field && !errors[field]) errors[field] = issue.message;
  }
  return errors;
}

/**
 * Designed duplicate error of "paquete editar", naming what actually collides: the
 * number of classes, the level (or the modality, which has none) and the discipline.
 */
export function duplicatePackageMessage(pkg: {
  classesPerMonth: number;
  modality: Modality;
  level: number | null;
  disciplineName: string;
}): string {
  const classes = `${pkg.classesPerMonth} ${pkg.classesPerMonth === 1 ? "clase" : "clases"}`;
  const scope = pkg.level === null ? MODALITY_LABEL[pkg.modality] : `Nivel ${pkg.level}`;
  return `Ya existe un paquete de ${classes} para ${scope} en ${pkg.disciplineName}.`;
}

/** Routes of the admin package screens (S12). */
export const PACKAGES_PATH = "/admin/paquetes";
export const NEW_PACKAGE_PATH = `${PACKAGES_PATH}/nuevo`;
export const packagePath = (id: string) => `${PACKAGES_PATH}/${id}`;

/* Colombian pesos, no decimals (ADR-0011): "$180.000". */
const PRICE_FORMAT = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
});

export function formatPriceCop(value: number): string {
  // es-CO renders a non-breaking space after the symbol; the design writes "$180.000".
  return PRICE_FORMAT.format(value).replace(/\s/g, "");
}

/** Designed row subtitle of "Admin · … · paquetes", with the ADR-0009 fields. */
export function packageMeta(pkg: {
  priceCop: number;
  discipline: string;
  modality: Modality;
  level: number | null;
}): string {
  const parts = [
    `${formatPriceCop(pkg.priceCop)} COP al mes`,
    pkg.discipline,
    MODALITY_LABEL[pkg.modality],
  ];
  if (pkg.level !== null) parts.push(`Nivel ${pkg.level}`);
  return parts.join(" · ");
}
