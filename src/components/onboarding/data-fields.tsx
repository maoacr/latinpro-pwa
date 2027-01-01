"use client";

import { cn } from "cn";

import { ADDRESS_LABEL, AddressFields } from "@/components/forms/address-fields";
import { DateControl, Field, FieldGrid, SelectControl, controlA11y } from "@/components/forms/field";
import { NAME_FIELDS, NameFields, nameFieldLabels } from "@/components/forms/name-fields";
import { CLUB_TAG, READ_ONLY_TAG } from "@/components/forms/words";
import { DOC_TYPE_NAME } from "@/lib/accounts/doc-types";
import { MAX_INJURIES } from "@/lib/health/injuries";
import type { ProfileIdentity, SavedGuardian } from "@/lib/onboarding/personal-data";
import { fullName } from "@/lib/people/full-name";
import {
  EMERGENCY_NAME,
  GUARDIAN_NAME,
  type HomeValues,
  RELATIONSHIPS,
  SECOND_GUARDIAN_NAME,
  type StepValues,
} from "@/lib/onboarding/schema";

import { fieldControl, fieldGroup, fieldGroupTitle, readOnlyControl, secondaryButton } from "./styles";

/*
 * Fields of each section of the personal data (ADR-0022), the same in the first login
 * ("Primer ingreso · … · datos …") and in "Mi cuenta". They render only the fields: the form,
 * its notes and its buttons belong to each screen.
 */

/** "Lesión 2: año" for each field of the list of injuries. */
const INJURY_LABEL = Object.fromEntries(
  Array.from({ length: MAX_INJURIES }, (_, index) =>
    Object.entries({ name: "nombre", month: "mes", year: "año", day: "día" }).map(([field, label]) => [
      `injuries.${index}.${field}`,
      `Lesión ${index + 1}, ${label}`,
    ]),
  ).flat(),
);

/** Names of the fields in the error summary, in the order they are shown. */
const FIELD_LABEL: Record<string, string> = {
  ...nameFieldLabels(GUARDIAN_NAME),
  birthDate: "Fecha de nacimiento",
  relationship: "Parentesco",
  phone: "Celular",
  ...ADDRESS_LABEL,
  neighborhood: "Barrio",
  city: "Ciudad",
  ...nameFieldLabels(SECOND_GUARDIAN_NAME, "del segundo acudiente"),
  secondRelationship: "Parentesco del segundo acudiente",
  secondPhone: "Celular del segundo acudiente",
  ...nameFieldLabels(EMERGENCY_NAME),
  emergencyPhone: "Celular",
  eps: "EPS",
  bloodType: "Tipo de sangre",
  allergies: "Alergias",
  medications: "Medicamentos",
  hasInjuries: "Lesiones",
  ...INJURY_LABEL,
  hasConditions: "Condiciones médicas",
  medicalConditions: "Condición médica",
};

/** Lines of the error summary, each one linked to its field. */
export function errorItems(
  errors: Record<string, string | undefined>,
  idOf: (field: string) => string,
  labels: Record<string, string> = FIELD_LABEL,
) {
  return Object.keys(labels)
    .filter((field) => errors[field])
    .map((field) => ({ href: `#${idOf(field)}`, text: `${labels[field]}: ${errors[field]}` }));
}

export type FieldsProps<V> = {
  values: V;
  errors: Record<string, string | undefined>;
  idOf: (field: string) => string;
  /** `at` is where the error was, when the value is a list: only that one goes away. */
  onChange: <K extends keyof V & string>(field: K, value: V[K], at?: string) => void;
};

/** The errors without the ones of a field, or of a whole list. */
export const withoutErrors = (errors: Record<string, string | undefined>, field: string) =>
  Object.fromEntries(Object.entries(errors).filter(([key]) => key !== field && !key.startsWith(`${field}.`)));

type TextOptions = {
  label: string;
  required?: boolean;
  placeholder: string;
  type?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  autoComplete?: string;
  hint?: string;
};

/** Text input of one of the values, with its label, tag and inline error. */
export function TextField<V extends Record<K, string>, K extends keyof V & string>({
  name,
  form: { values, errors, idOf, onChange },
  label,
  required = false,
  placeholder,
  type = "text",
  inputMode,
  autoComplete = "off",
  hint,
}: TextOptions & { name: K; form: FieldsProps<V> }) {
  const error = errors[name];
  return (
    <Field id={idOf(name)} label={label} required={required} error={error} hint={hint}>
      <input
        {...controlA11y(idOf(name), { error, required, hint: Boolean(hint) })}
        type={type}
        inputMode={inputMode}
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={values[name]}
        onChange={(event) => onChange(name, event.target.value as V[K])}
        className={fieldControl}
      />
    </Field>
  );
}

export function SelectField<V extends Record<K, string>, K extends keyof V & string>({
  name,
  form: { values, errors, idOf, onChange },
  label,
  required = false,
  options,
}: {
  name: K;
  form: FieldsProps<V>;
  label: string;
  required?: boolean;
  options: readonly string[];
}) {
  const error = errors[name];
  return (
    <Field id={idOf(name)} label={label} required={required} error={error}>
      <SelectControl
        {...controlA11y(idOf(name), { error, required })}
        value={values[name]}
        onChange={(event) => onChange(name, event.target.value as V[K])}
      >
        <option value="">Elige una opción</option>
        {options.map((value) => (
          <option key={value} value={value}>
            {value}
          </option>
        ))}
      </SelectControl>
    </Field>
  );
}

/** What is shown and not edited here: by default, what the academy registered. */
export function ClubField({
  id,
  label,
  value,
  tag = CLUB_TAG,
}: {
  id: string;
  label: string;
  value: string;
  tag?: string;
}) {
  return (
    <Field id={id} label={label} required={false} tag={tag}>
      <input id={id} readOnly value={value} className={readOnlyControl} />
    </Field>
  );
}

const PHONE = { label: "Celular", type: "tel", inputMode: "tel", placeholder: "300 000 0000" } as const;

export function PhoneField<V extends Record<K, string>, K extends keyof V & string>(props: {
  name: K;
  form: FieldsProps<V>;
  required?: boolean;
  hint?: string;
  /** When the form has more than one phone and no group around it says whose this one is. */
  label?: string;
}) {
  return <TextField {...PHONE} {...props} />;
}

type RegisteredNames = Pick<ProfileIdentity, "firstName" | "secondName" | "firstSurname" | "secondSurname">;

/** Her names: the registered ones as they are, and the second ones that are missing, to fill in. */
export function RegisteredNameFields<V extends { secondName: string; secondSurname: string }>({
  names,
  form,
}: {
  names: RegisteredNames;
  form: FieldsProps<V>;
}) {
  return NAME_FIELDS.map(({ name, label, placeholder }) => {
    const registered = names[name];
    return registered || name === "firstName" || name === "firstSurname" ? (
      <ClubField key={name} id={form.idOf(name)} label={label} value={registered ?? ""} />
    ) : (
      <TextField key={name} name={name} form={form} label={label} placeholder={placeholder} />
    );
  });
}

export function IdentityStepFields({
  profile,
  ...form
}: FieldsProps<StepValues["identidad"]> & { profile: ProfileIdentity }) {
  const { values, errors, idOf, onChange } = form;
  return (
    <FieldGrid>
      <RegisteredNameFields names={profile} form={form} />
      <ClubField id={idOf("docType")} label="Tipo de documento" value={DOC_TYPE_NAME[profile.docType]} />
      <ClubField id={idOf("docNumber")} label="N.º de documento" value={profile.docNumber} />
      <Field id={idOf("birthDate")} label="Fecha de nacimiento" required error={errors.birthDate}>
        <DateControl
          {...controlA11y(idOf("birthDate"), { error: errors.birthDate, required: true })}
          type="date"
          autoComplete="bday"
          value={values.birthDate}
          onChange={(event) => onChange("birthDate", event.target.value)}
        />
      </Field>
    </FieldGrid>
  );
}

/** Where she lives: the address by parts, the neighborhood and the city. */
export function HomeFields({
  titled = false,
  ...form
}: FieldsProps<HomeValues> & {
  /** With "Dirección" over the address, for a form that has other fields around it. */
  titled?: boolean;
}) {
  const { values, errors, idOf, onChange } = form;
  const address = <AddressFields values={values} errors={errors} idOf={idOf} onChange={onChange} />;
  return (
    <>
      {titled ? (
        <fieldset className={fieldGroup}>
          <legend className={fieldGroupTitle}>Dirección</legend>
          {address}
        </fieldset>
      ) : (
        address
      )}
      <FieldGrid>
        <TextField name="neighborhood" form={form} label="Barrio" required placeholder="Escribe el barrio" />
        <TextField
          name="city"
          form={form}
          label="Ciudad"
          required
          placeholder="Escribe la ciudad"
          autoComplete="address-level2"
        />
      </FieldGrid>
    </>
  );
}

export function ContactStepFields(form: FieldsProps<StepValues["contacto"]>) {
  return (
    <>
      <FieldGrid>
        <PhoneField name="phone" form={form} />
      </FieldGrid>
      <HomeFields {...form} titled />
    </>
  );
}

export function GuardianStepFields({
  main,
  isWaiting = false,
  ...form
}: FieldsProps<StepValues["acudiente"]> & {
  /** The main guardian once she accepted the terms: only her phone changes (ADR-0021). */
  main?: SavedGuardian | null;
  /** Another main guardian has to accept: who the guardians are waits, and only the phones change (L102). */
  isWaiting?: boolean;
}) {
  const { values, errors, idOf, onChange } = form;
  const names = { values: values as Omit<StepValues["acudiente"], "hasSecond">, errors, idOf };
  // A name that was saved before it had parts still needs them, to save anything.
  const isSecondFixed = isWaiting && Boolean(values.secondFirstName && values.secondFirstSurname);
  return (
    <>
      <FieldGrid>
        {main ? (
          <>
            <ClubField id={idOf("mainName")} label="Nombre" value={main.name} tag={READ_ONLY_TAG} />
            <ClubField id={idOf("mainRelationship")} label="Parentesco" value={main.relationship} tag={READ_ONLY_TAG} />
          </>
        ) : (
          <>
            <NameFields {...names} keys={GUARDIAN_NAME} onChange={onChange} />
            <SelectField name="relationship" form={form} label="Parentesco" required options={RELATIONSHIPS} />
          </>
        )}
        <PhoneField name="phone" form={form} required />
      </FieldGrid>
      {values.hasSecond ? (
        <fieldset className={fieldGroup}>
          <legend className={fieldGroupTitle}>Segundo acudiente</legend>
          <FieldGrid>
            {isSecondFixed ? (
              <>
                <ClubField
                  id={idOf("secondName")}
                  label="Nombre"
                  value={fullName({
                    firstName: values.secondFirstName,
                    secondName: values.secondSecondName,
                    firstSurname: values.secondFirstSurname,
                    secondSurname: values.secondSecondSurname,
                  })}
                  tag={READ_ONLY_TAG}
                />
                <ClubField
                  id={idOf("secondRelationship")}
                  label="Parentesco"
                  value={values.secondRelationship}
                  tag={READ_ONLY_TAG}
                />
              </>
            ) : (
              <>
                <NameFields {...names} keys={SECOND_GUARDIAN_NAME} onChange={onChange} />
                <SelectField name="secondRelationship" form={form} label="Parentesco" required options={RELATIONSHIPS} />
              </>
            )}
            <PhoneField name="secondPhone" form={form} required />
          </FieldGrid>
          {isWaiting ? null : (
            <button
              type="button"
              onClick={() => onChange("hasSecond", false)}
              className={cn(secondaryButton, "mt-4 w-full")}
            >
              Quitar segundo acudiente
            </button>
          )}
        </fieldset>
      ) : isWaiting ? null : (
        <button type="button" onClick={() => onChange("hasSecond", true)} className={cn(secondaryButton, "w-full")}>
          Agregar segundo acudiente
        </button>
      )}
    </>
  );
}

export function EmergencyStepFields(form: FieldsProps<StepValues["emergencia"]>) {
  const { values, errors, idOf, onChange } = form;
  return (
    <FieldGrid>
      <NameFields keys={EMERGENCY_NAME} values={values} errors={errors} idOf={idOf} onChange={onChange} />
      <PhoneField name="emergencyPhone" form={form} required />
    </FieldGrid>
  );
}
