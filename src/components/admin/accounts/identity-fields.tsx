"use client";

import { Field, SelectControl } from "@/components/admin/athletes/form-parts";
import { fieldControl } from "@/components/admin/athletes/styles";
import { readOnlyControl } from "@/components/onboarding/styles";
import {
  DOC_TYPES,
  DOC_TYPE_LABEL,
  type DocType,
  type IdentityFormValues,
} from "@/lib/accounts/identity-schema";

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
  { name: "firstName", label: "Primer nombre", required: true, placeholder: "Escribe el primer nombre" },
  { name: "secondName", label: "Segundo nombre", required: false, placeholder: "Escribe el segundo nombre" },
  {
    name: "firstSurname",
    label: "Primer apellido",
    required: true,
    placeholder: "Escribe el primer apellido",
  },
  {
    name: "secondSurname",
    label: "Segundo apellido",
    required: false,
    placeholder: "Escribe el segundo apellido",
  },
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
  values,
  errors,
  idOf,
  onChange,
  readOnly = [],
}: {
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
      const value = name === "docType" ? DOC_TYPE_LABEL[values.docType as DocType] : values[name];
      return (
        <Field key={name} id={id} label={label} required={required} tag="Cargado por el club">
          <input id={id} readOnly value={value} className={readOnlyControl} />
        </Field>
      );
    }
    const control = {
      id,
      value: values[name],
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
        onChange(name, event.target.value),
      "aria-required": required ? ("true" as const) : undefined,
      "aria-invalid": errors[name] ? true : undefined,
      "aria-describedby": errors[name] ? `${id}-error` : undefined,
    };
    return (
      <Field key={name} id={id} label={label} required={required} error={errors[name]}>
        {name === "docType" ? (
          <SelectControl {...control}>
            {DOC_TYPES.map((type) => (
              <option key={type} value={type}>
                {DOC_TYPE_LABEL[type]}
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
