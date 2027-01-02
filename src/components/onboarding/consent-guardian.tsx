"use client";

import { useState } from "react";

import { Field, FieldGrid, SelectControl, controlA11y } from "@/components/forms/field";
import { NAME_PARTS, NameFields } from "@/components/forms/name-fields";
import { OptionRows } from "@/components/forms/option-rows";
import { ADULT_DOC_TYPES, docTypeLabel } from "@/lib/accounts/doc-types";
import type { ConsentContext, GuardianPrefill, RegisteredGuardian } from "@/lib/onboarding/consent";
import {
  CONSENT_NAME,
  type ConsentField,
  type ConsentValues,
  type FieldErrors,
  OTHER_GUARDIAN,
  RELATIONSHIPS,
} from "@/lib/onboarding/schema";
import { EMPTY_NAME } from "@/lib/people/full-name";

import { fieldControl, fieldGroup, fieldGroupTitle, linkButton, note } from "./styles";

/*
 * Who accepts the terms for a minor (ADR-0021). When the academy registered her guardians, the one
 * who accepts says who she is and only writes what is missing, her document (ADR-0022, L101).
 * The options have no artboard: they are the rows of "elegir plan".
 */

export const WHO_ACCEPTS = "¿Quién acepta los términos?";
export const SOMEBODY_ELSE = "Otra persona";
export const MAIN_HINT = "Quien acepta queda como acudiente principal.";
export const WHO_STAYS = "¿Quién queda como segundo acudiente?";
export const WHO_STAYS_HINT =
  "Una deportista tiene máximo dos acudientes: quien acepta y uno más. La persona que no elijas se quita de sus acudientes.";
export const CORRECT = "Corregir nombre o parentesco";
export const staysNote = (name: string) => `${name} sigue como segundo acudiente.`;

export type GuardianContext = Pick<ConsentContext, "guardians" | "lastGuardian" | "becomesMain">;

export type GuardianFields = Omit<ConsentValues, "termsAccepted" | "dataPolicyAccepted" | "declarationAccepted">;

const NOBODY: GuardianPrefill = { name: EMPTY_NAME, docType: "", docNumber: "", relationship: "" };

/** The fields of one person, with what is already known of her. */
export const fieldsOf = (
  guardianId: string,
  { name, docType, docNumber, relationship }: GuardianPrefill = NOBODY,
): GuardianFields => ({
  guardianId,
  keepGuardianId: "",
  guardianFirstName: name.firstName,
  guardianSecondName: name.secondName,
  guardianFirstSurname: name.firstSurname,
  guardianSecondSurname: name.secondSurname,
  guardianDocType: docType || "CC",
  guardianDocNumber: docNumber,
  guardianRelationship: relationship,
});

/** The fields of whoever accepts. */
export const guardianFields = ({ guardians, lastGuardian }: GuardianContext, guardianId: string) =>
  fieldsOf(
    guardianId,
    guardians.find(({ id }) => id === guardianId) ?? (guardianId === OTHER_GUARDIAN ? (lastGuardian ?? undefined) : undefined),
  );

/** Without registered guardians there is nothing to choose: she writes who she is. */
export const firstGuardianFields = (context: GuardianContext) =>
  guardianFields(context, context.guardians.length ? "" : OTHER_GUARDIAN);

/** An athlete has at most two guardians, so somebody else takes the place of one of the two. */
export const asksWhoStays = ({ guardians, becomesMain }: GuardianContext, guardianId: string) =>
  becomesMain && guardians.length === 2 && guardianId === OTHER_GUARDIAN;

const option = ({ id, fullName, relationship }: RegisteredGuardian) => ({
  value: id,
  label: fullName,
  meta: relationship,
});

type Props = {
  context: GuardianContext;
  values: ConsentValues;
  errors: FieldErrors<ConsentField>;
  idOf: (field: ConsentField) => string;
  onChange: <K extends ConsentField>(field: K, value: ConsentValues[K]) => void;
  /** Another person accepts, so what the one before had answered is not hers. */
  onChoose: (guardianId: string) => void;
};

export function ConsentGuardian({ context, values, errors, idOf, onChange, onChoose }: Props) {
  const { guardians, becomesMain } = context;
  const isOther = values.guardianId === OTHER_GUARDIAN;
  return (
    <>
      {guardians.length ? (
        <fieldset className={fieldGroup}>
          <legend className={fieldGroupTitle}>{WHO_ACCEPTS}</legend>
          <OptionRows
            id={idOf("guardianId")}
            label={WHO_ACCEPTS}
            options={[...guardians.map(option), { value: OTHER_GUARDIAN, label: SOMEBODY_ELSE }]}
            value={values.guardianId}
            error={errors.guardianId}
            hint={becomesMain ? MAIN_HINT : undefined}
            onChange={onChoose}
          />
        </fieldset>
      ) : null}
      {values.guardianId ? (
        // Each person starts with her own fields closed or open.
        <GuardianFieldset key={values.guardianId} isOpen={isOther} {...{ values, errors, idOf, onChange }} />
      ) : null}
      {asksWhoStays(context, values.guardianId) ? (
        <fieldset className={fieldGroup}>
          <legend className={fieldGroupTitle}>{WHO_STAYS}</legend>
          <OptionRows
            id={idOf("keepGuardianId")}
            label={WHO_STAYS}
            options={guardians.map(option)}
            value={values.keepGuardianId}
            error={errors.keepGuardianId}
            hint={WHO_STAYS_HINT}
            onChange={(id) => onChange("keepGuardianId", id)}
          />
        </fieldset>
      ) : null}
      {isOther && becomesMain && guardians.length === 1 ? (
        <p className={note}>{staysNote(guardians[0].fullName)}</p>
      ) : null}
    </>
  );
}

/** Of somebody the academy registered only her document is asked; the rest opens to correct it. */
export function GuardianFieldset({
  isOpen: startsOpen = false,
  values,
  errors,
  idOf,
  onChange,
}: Pick<Props, "values" | "errors" | "idOf" | "onChange"> & { isOpen?: boolean }) {
  const isKnown = Boolean(values.guardianFirstName && values.guardianFirstSurname && values.guardianRelationship);
  const [isOpen, setIsOpen] = useState(startsOpen || !isKnown);
  const hasError =
    Boolean(errors.guardianRelationship) || NAME_PARTS.some((part) => Boolean(errors[CONSENT_NAME[part]]));
  const showsIdentity = isOpen || hasError;
  return (
    <fieldset className={fieldGroup}>
      <legend className={fieldGroupTitle}>Datos del acudiente</legend>
      <div className="flex flex-col gap-stack">
        <FieldGrid>
          {showsIdentity ? (
            <NameFields keys={CONSENT_NAME} values={values} errors={errors} idOf={idOf} onChange={onChange} />
          ) : null}
          <Field id={idOf("guardianDocType")} label="Tipo de documento" required error={errors.guardianDocType}>
            <SelectControl
              {...controlA11y(idOf("guardianDocType"), { error: errors.guardianDocType, required: true })}
              value={values.guardianDocType}
              onChange={(event) => onChange("guardianDocType", event.target.value)}
            >
              {ADULT_DOC_TYPES.map((type) => (
                <option key={type} value={type}>
                  {docTypeLabel(type)}
                </option>
              ))}
            </SelectControl>
          </Field>
          <Field id={idOf("guardianDocNumber")} label="Número de documento" required error={errors.guardianDocNumber}>
            <input
              {...controlA11y(idOf("guardianDocNumber"), { error: errors.guardianDocNumber, required: true })}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="Escribe el número"
              value={values.guardianDocNumber}
              onChange={(event) => onChange("guardianDocNumber", event.target.value)}
              className={fieldControl}
            />
          </Field>
          {showsIdentity ? (
            <Field id={idOf("guardianRelationship")} label="Parentesco" required error={errors.guardianRelationship}>
              <SelectControl
                {...controlA11y(idOf("guardianRelationship"), { error: errors.guardianRelationship, required: true })}
                value={values.guardianRelationship}
                onChange={(event) => onChange("guardianRelationship", event.target.value)}
              >
                <option value="">Elige una opción</option>
                {RELATIONSHIPS.map((relationship) => (
                  <option key={relationship} value={relationship}>
                    {relationship}
                  </option>
                ))}
              </SelectControl>
            </Field>
          ) : null}
        </FieldGrid>
        {showsIdentity ? null : (
          <button type="button" onClick={() => setIsOpen(true)} className={`${linkButton} self-start py-2`}>
            {CORRECT}
          </button>
        )}
      </div>
    </fieldset>
  );
}
