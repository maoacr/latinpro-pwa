"use client";

import { Field, SelectControl, controlA11y } from "@/components/forms/field";
import { NAME_FIELDS } from "@/components/forms/name-fields";
import { fieldControl, readOnlyControl } from "@/components/forms/styles";
import { type DocType, docTypeLabel } from "@/lib/accounts/doc-types";
import type { IdentityFormValues } from "@/lib/accounts/identity-schema";

/*
 * Identity fields of "Admin · … · deportista crear" and "entrenador alta": the same six
 * fields for every admin-provisioned account (ADR-0006). The second surname is optional,
 * although the artboards mark it "Obligatorio" (ADR-0006, ADR-0036).
 *
 * Renders only the fields, so each form keeps its own card, grid and extra fields.
 */

export type IdentityField = keyof IdentityFormValues;

type FieldSpec = {
  name: IdentityField;
  label: string;
  required: boolean;
  placeholder?: string;
  inputMode?: "numeric";
};

const FIELDS: readonly FieldSpec[] = [
  ...NAME_FIELDS,
  { name: "docType", label: "Tipo de documento", required: true },
  {
    name: "docNumber",
    label: "Número de documento",
    required: true,
    placeholder: "Escribe el número",
    inputMode: "numeric",
  },
];

export const IDENTITY_FIELD_ORDER: readonly IdentityField[] = FIELDS.map((field) => field.name);

export const IDENTITY_FIELD_LABEL = Object.fromEntries(
  FIELDS.map((field) => [field.name, field.label]),
) as Record<IdentityField, string>;

export function IdentityFields({
  docTypes,
  values,
  errors,
  idOf,
  onChange,
  readOnly = [],
}: {
  /** Document types this role can have, in the order of the picker. */
  docTypes: readonly DocType[];
  values: IdentityFormValues;
  errors: Partial<Record<IdentityField, string>>;
  idOf: (field: IdentityField) => string;
  onChange: (field: IdentityField, value: string) => void;
  /** Fields shown with the "Cargado por el club" style, without editing them. */
  readOnly?: readonly IdentityField[];
}) {
  return FIELDS.map(({ name, label, required, placeholder, inputMode }) => {
    const id = idOf(name);
    if (readOnly.includes(name)) {
      const value = name === "docType" ? docTypeLabel(values.docType as DocType) : values[name];
      return (
        <Field key={name} id={id} label={label} required={required} tag="Cargado por el club">
          <input id={id} readOnly value={value} className={readOnlyControl} />
        </Field>
      );
    }
    const control = {
      ...controlA11y(id, { error: errors[name], required }),
      value: values[name],
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
        onChange(name, event.target.value),
    };
    return (
      <Field key={name} id={id} label={label} required={required} error={errors[name]}>
        {name === "docType" ? (
          <SelectControl {...control}>
            {docTypes.map((type) => (
              <option key={type} value={type}>
                {docTypeLabel(type)}
              </option>
            ))}
          </SelectControl>
        ) : (
          <input
            {...control}
            type="text"
            inputMode={inputMode}
            autoComplete="off"
            placeholder={placeholder}
            className={fieldControl}
          />
        )}
      </Field>
    );
  });
}
