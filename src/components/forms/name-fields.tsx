import type { PersonName } from "@/lib/people/full-name";

import { Field, controlA11y } from "./field";
import { fieldControl } from "./styles";

/*
 * The four fields of a person's name, the same in every form: athletes and coaches
 * (IdentityFields), guardians and emergency contact. Renders only the fields, to place
 * inside a FieldGrid.
 */

export type NamePart = keyof PersonName;

export const NAME_FIELDS: ReadonlyArray<{
  name: NamePart;
  label: string;
  required: boolean;
  placeholder: string;
}> = [
  { name: "firstName", label: "Primer nombre", required: true, placeholder: "Escribe el primer nombre" },
  { name: "secondName", label: "Segundo nombre", required: false, placeholder: "Escribe el segundo nombre" },
  { name: "firstSurname", label: "Primer apellido", required: true, placeholder: "Escribe el primer apellido" },
  { name: "secondSurname", label: "Segundo apellido", required: false, placeholder: "Escribe el segundo apellido" },
];

export const NAME_PARTS = NAME_FIELDS.map(({ name }) => name);

/** Labels for an error summary, e.g. "Primer nombre del segundo acudiente". */
export function nameFieldLabels<K extends string>(keys: Record<NamePart, K>, of = ""): Record<K, string> {
  return Object.fromEntries(
    NAME_FIELDS.map(({ name, label }) => [keys[name], of ? `${label} ${of}` : label]),
  ) as Record<K, string>;
}

export function NameFields<K extends string>({
  keys,
  values,
  errors,
  idOf,
  onChange,
}: {
  /** Form field that holds each part. */
  keys: Record<NamePart, K>;
  values: Record<K, string>;
  errors: Partial<Record<K, string>>;
  idOf: (field: K) => string;
  onChange: (field: K, value: string) => void;
}) {
  return NAME_FIELDS.map(({ name, label, required, placeholder }) => {
    const key = keys[name];
    return (
      <Field key={key} id={idOf(key)} label={label} required={required} error={errors[key]}>
        <input
          {...controlA11y(idOf(key), { error: errors[key], required })}
          type="text"
          autoComplete="off"
          placeholder={placeholder}
          value={values[key]}
          onChange={(event) => onChange(key, event.target.value)}
          className={fieldControl}
        />
      </Field>
    );
  });
}
