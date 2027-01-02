"use client";

import { cn } from "cn";

import {
  type AddressField,
  type AddressValues,
  PLACE_TYPE_LABEL,
  type PlaceType,
  ROAD_TYPE_LABEL,
  addressPreview,
  isNamedRoad,
} from "@/lib/address/address";

import { Field, FieldGrid, PrefixedInput, SelectControl, controlA11y } from "./field";
import { fieldControl, fieldHint } from "./styles";

/*
 * Address by parts, in the order of the nomenclature the owner asked for: kind of road,
 * number and letter; "#" number and letter "-" plate; and the detail of the home. An address
 * without nomenclature is written whole. The line below the fields reads it back.
 */

export const SUFFIX_HINT =
  "En Letra también puedes escribir Bis, Sur, Este, Norte u Oeste. Por ejemplo: A Bis Sur.";

export const ADDRESS_LABEL: Record<AddressField, string> = {
  roadType: "Tipo de vía",
  roadNumber: "Número de la vía",
  roadSuffix: "Letra de la vía",
  crossNumber: "Número después del #",
  crossSuffix: "Letra después del #",
  plate: "Número después del guion",
  addressOther: "Dirección",
  placeType: "Tipo de vivienda",
  placeName: "Nombre",
  tower: "Torre o bloque",
  floor: "Piso",
  unit: "Casa o apartamento",
  addressDetail: "Más detalles",
};

type TextSpec = {
  /** Short visible label. */
  label: string;
  /** Rest of the label for screen readers, when two fields share the short one. */
  context?: string;
  required?: boolean;
  placeholder: string;
  prefix?: string;
  numeric?: boolean;
  wide?: boolean;
};

/** Tower and floor are short: they share a line on the phone. */
const TOWER_AND_FLOOR: Array<[AddressField, TextSpec]> = [
  ["tower", { label: "Torre", context: "o bloque", placeholder: "Ej.: 3" }],
  ["floor", { label: "Piso", placeholder: "Ej.: 5" }],
];

/** Fields of each kind of home, in order. "Más detalles" closes all of them. */
const PLACE_FIELDS: Record<PlaceType, Array<[AddressField, TextSpec]>> = {
  house: [
    ["floor", { label: "Piso", placeholder: "Ej.: 2", wide: true }],
    ["unit", { label: "Apartamento", placeholder: "Ej.: 201", wide: true }],
  ],
  complex: [
    ["placeName", { label: "Nombre del conjunto", required: true, placeholder: "Escribe el nombre", wide: true }],
    ...TOWER_AND_FLOOR,
    ["unit", { label: "Casa o apartamento", required: true, placeholder: "Ej.: Apto 502", wide: true }],
  ],
  building: [
    ["placeName", { label: "Nombre del edificio", placeholder: "Escribe el nombre", wide: true }],
    ...TOWER_AND_FLOOR,
    ["unit", { label: "Apartamento", required: true, placeholder: "Ej.: 502", wide: true }],
  ],
};

const DETAIL: TextSpec = { label: "Más detalles", placeholder: "Ej.: portería 2", wide: true };

export function AddressFields({
  values,
  errors,
  idOf,
  onChange,
}: {
  values: AddressValues;
  errors: Partial<Record<AddressField, string>>;
  idOf: (field: AddressField) => string;
  onChange: (field: AddressField, value: string) => void;
}) {
  const text = (name: AddressField, spec: TextSpec) => {
    const { label, context, required = false, placeholder, prefix, numeric, wide } = spec;
    const control = {
      ...controlA11y(idOf(name), { error: errors[name], required }),
      type: "text",
      inputMode: numeric ? ("numeric" as const) : undefined,
      autoComplete: "off",
      placeholder,
      value: values[name],
      onChange: (event: React.ChangeEvent<HTMLInputElement>) => onChange(name, event.target.value),
    };
    return (
      <Field
        key={name}
        id={idOf(name)}
        label={
          <>
            {label}
            {context ? <span className="sr-only"> {context}</span> : null}
          </>
        }
        required={required}
        error={errors[name]}
        wide={wide}
      >
        {prefix ? <PrefixedInput {...control} prefix={prefix} /> : <input {...control} className={fieldControl} />}
      </Field>
    );
  };

  const select = (name: AddressField, label: string, options: Record<string, string>, wide = false) => (
    <Field id={idOf(name)} label={label} required error={errors[name]} wide={wide}>
      <SelectControl
        {...controlA11y(idOf(name), { error: errors[name], required: true })}
        value={values[name]}
        onChange={(event) => onChange(name, event.target.value)}
      >
        <option value="">Elige una opción</option>
        {Object.entries(options).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </SelectControl>
    </Field>
  );

  const whole = values.roadType === "other";
  const named = isNamedRoad(values.roadType);
  const preview = addressPreview(values);

  return (
    <div className="flex flex-col gap-stack">
      <FieldGrid columns={whole ? 2 : 3}>
        {select("roadType", "Tipo de vía", ROAD_TYPE_LABEL, !whole)}
        {whole ? (
          text("addressOther", {
            label: "Dirección",
            required: true,
            placeholder: "Ej.: Manzana 5, casa 12",
          })
        ) : (
          <>
            {text("roadNumber", {
              label: named ? "Número o nombre" : "Número",
              context: "de la vía",
              required: true,
              placeholder: named ? "Ej.: Boyacá" : "Ej.: 7",
              numeric: !named,
            })}
            {text("roadSuffix", { label: "Letra", context: "de la vía", placeholder: "Ej.: A" })}
            {text("crossNumber", {
              label: "Número",
              context: "después del #",
              required: true,
              placeholder: "Ej.: 12",
              prefix: "#",
              numeric: true,
            })}
            {text("crossSuffix", { label: "Letra", context: "después del #", placeholder: "Ej.: B" })}
            {text("plate", {
              label: "Placa",
              context: "(número después del guion)",
              required: true,
              placeholder: "Ej.: 30",
              prefix: "-",
              numeric: true,
              wide: true,
            })}
          </>
        )}
      </FieldGrid>

      {whole ? null : (
        <>
          <p className={fieldHint}>{SUFFIX_HINT}</p>
          <FieldGrid columns="2-compact">
            {select("placeType", "Tipo de vivienda", PLACE_TYPE_LABEL, true)}
            {(PLACE_FIELDS[values.placeType as PlaceType] ?? []).map(([name, spec]) => text(name, spec))}
            {values.placeType ? text("addressDetail", DETAIL) : null}
          </FieldGrid>
        </>
      )}

      <p aria-live="polite" className={cn(fieldHint, !preview && "sr-only")}>
        {preview ? (
          <>
            Así queda: <span className="text-foreground">{preview}</span>
          </>
        ) : null}
      </p>
    </div>
  );
}
