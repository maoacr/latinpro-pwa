"use client";

import { AccountForm, type FormWords, GUARDIAN_CHANGE_TEXT } from "@/components/account/account-form";
import { NAME_FIELDS, NameFields, nameFieldLabels } from "@/components/forms/name-fields";
import { OptionRows } from "@/components/forms/option-rows";
import { type FieldsProps, PhoneField, SelectField } from "@/components/onboarding/data-fields";
import { fieldGroup, fieldGroupTitle } from "@/components/onboarding/styles";
import {
  type ChangeValues,
  type Guardian,
  NOBODY_STAYS,
  type RequestResult,
  emptyChange,
  leavesAsEmergency,
  outcomeOf,
  outcomeText,
  parseChange,
} from "@/lib/guardians/change";
import type { GuardiansSeen } from "@/lib/guardians/data";
import { OTHER_GUARDIAN, RELATIONSHIPS } from "@/lib/onboarding/schema";

import { FieldGrid } from "./form-parts";
import { note } from "./styles";

/*
 * "Cambiar acudiente principal" (ADR-0021, L102): the admin says who it will be and what happens with
 * the one of now, and the change waits until that person accepts the terms. It has no artboard: it is
 * the form of "Corregir datos" with the options of "elegir plan".
 */

export const FORM_TITLE = "Nuevo acudiente principal";
export const WHO_NEXT = "¿Quién será el acudiente principal?";
export const WHO_STAYS = "¿Quién queda como segundo acudiente?";
export const STAYS_HINT = "Una deportista tiene máximo dos acudientes. Quien no elijas deja de serlo cuando el cambio se complete.";
export const SUBMIT = "Pedir el cambio";
export const REQUESTED = "Cambio pedido";
export const REQUESTED_TEXT = "Queda pendiente hasta que el nuevo acudiente acepte los términos.";
export const waitsNote = (main: string) =>
  `${main} sigue como acudiente principal hasta que el nuevo acepte los términos en la app de la deportista, con su documento. Después la app pregunta otra vez por el permiso de fotos y videos.`;
export const emergencyNote = (name: string) =>
  `${name} también es el contacto de emergencia, y eso no cambia solo. Si hace falta, corrígelo en "Datos".`;

const WORDS: FormWords = {
  unsaved: "Todavía no has pedido el cambio de acudiente.",
  changed: "Los acudientes cambiaron mientras tenías esta pantalla abierta, así que no pedimos el cambio. Carga los datos actuales y revísalos.",
  "filling-in": "La deportista está llenando sus datos en su primer ingreso.",
  "guardian-change": GUARDIAN_CHANGE_TEXT,
  error: "No pudimos pedir el cambio. Inténtalo de nuevo.",
};

const NAME_KEYS = {
  firstName: "firstName",
  secondName: "secondName",
  firstSurname: "firstSurname",
  secondSurname: "secondSurname",
} as const satisfies Record<(typeof NAME_FIELDS)[number]["name"], string>;

const FIELD_LABELS: Record<keyof ChangeValues, string> = {
  guardianId: WHO_NEXT,
  ...nameFieldLabels(NAME_KEYS, "del nuevo acudiente"),
  relationship: "Parentesco",
  phone: "Celular",
  keepId: WHO_STAYS,
};

const option = ({ id, name, relationship }: Guardian) => ({ value: id, label: name, meta: relationship });

type Props = {
  /** The main one first. */
  guardians: Guardian[];
  emergency: { name: string; phone: string } | null;
  seen: GuardiansSeen;
  backHref: string;
  requestAction: (values: unknown, seen: GuardiansSeen) => Promise<RequestResult>;
};

function ChangeFields({ guardians, emergency, ...form }: Pick<Props, "guardians" | "emergency"> & FieldsProps<ChangeValues>) {
  const { values, errors, idOf, onChange } = form;
  const others = guardians.filter(({ isMain }) => !isMain);
  const canStay = guardians.filter(({ id }) => id !== values.guardianId);
  const isReady = Boolean(values.guardianId && values.keepId);
  const outcome = outcomeOf(guardians, values);
  return (
    <>
      {others.length ? (
        <fieldset className={fieldGroup}>
          <legend className={fieldGroupTitle}>{WHO_NEXT}</legend>
          <OptionRows
            id={idOf("guardianId")}
            label={WHO_NEXT}
            options={[...others.map(option), { value: OTHER_GUARDIAN, label: "Otra persona" }]}
            value={values.guardianId}
            error={errors.guardianId}
            onChange={(guardianId) => {
              onChange("guardianId", guardianId);
              // Nobody is the main one and the second one.
              if (values.keepId === guardianId) onChange("keepId", "");
            }}
          />
        </fieldset>
      ) : null}
      {values.guardianId === OTHER_GUARDIAN ? (
        <fieldset className={fieldGroup}>
          <legend className={fieldGroupTitle}>Datos del nuevo acudiente</legend>
          <FieldGrid>
            <NameFields keys={NAME_KEYS} values={values} errors={errors} idOf={idOf} onChange={onChange} />
            <SelectField name="relationship" form={form} label="Parentesco" required options={RELATIONSHIPS} />
            <PhoneField name="phone" form={form} required />
          </FieldGrid>
        </fieldset>
      ) : null}
      {values.guardianId ? (
        <fieldset className={fieldGroup}>
          <legend className={fieldGroupTitle}>{WHO_STAYS}</legend>
          <OptionRows
            id={idOf("keepId")}
            label={WHO_STAYS}
            options={[...canStay.map(option), { value: NOBODY_STAYS, label: "Nadie más" }]}
            value={values.keepId}
            error={errors.keepId}
            hint={STAYS_HINT}
            onChange={(keepId) => onChange("keepId", keepId)}
          />
        </fieldset>
      ) : null}
      <div role="status" className="empty:hidden">
        {isReady ? (
          <div className={note}>
            <p className="m-0">{`Cuando el cambio se complete: ${outcomeText(outcome)}`}</p>
            {emergency && leavesAsEmergency(outcome.leaves, emergency) ? (
              <p className="m-0 mt-2">{emergencyNote(emergency.name)}</p>
            ) : null}
          </div>
        ) : null}
      </div>
    </>
  );
}

export function GuardianChangeRequestForm({ guardians, emergency, seen, backHref, requestAction }: Props) {
  return (
    <AccountForm
      title={FORM_TITLE}
      note={waitsNote(guardians[0].name)}
      submitLabel={SUBMIT}
      savedText={REQUESTED}
      afterSaving={() => REQUESTED_TEXT}
      words={WORDS}
      initial={emptyChange(guardians)}
      version={seen}
      parse={parseChange}
      saveAction={(values) => requestAction(values, seen)}
      backHref={backHref}
      fieldLabels={FIELD_LABELS}
    >
      {(form) => <ChangeFields {...form} guardians={guardians} emergency={emergency} />}
    </AccountForm>
  );
}
