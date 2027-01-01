"use client";

import { cn } from "cn";

import { AccountForm, CHANGED_TEXT, type FormWords, GUARDIAN_CHANGE_TEXT } from "@/components/account/account-form";
import { SECTION_TITLE } from "@/components/account/words";
import {
  ContactStepFields,
  EmergencyStepFields,
  type FieldsProps,
  GuardianStepFields,
  PhoneField,
} from "@/components/onboarding/data-fields";
import type { AccountResult } from "@/lib/accounts/account-schema";
import { type ContactCorrection, type SectionValues, parseContactChange } from "@/lib/onboarding/contact-change";
import type { Seen } from "@/lib/onboarding/contact-data";
import type { SavedGuardian } from "@/lib/onboarding/personal-data";
import type { ContactSection } from "@/lib/onboarding/schema";

import { FieldGrid } from "./form-parts";
import { secondaryButton } from "./styles";

/*
 * "Corregir datos" of an athlete (owner, L96; no artboard): the forms that she has in "Mi cuenta",
 * so the same data looks the same for both. Before her first login the address may be missing, like
 * when the academy registered her.
 */

export const FILLING_IN = "La deportista está llenando sus datos en su primer ingreso. Podrás corregirlos cuando lo termine.";
const WORDS: FormWords = {
  unsaved: "Tienes cambios sin guardar en los datos de la deportista.",
  changed: CHANGED_TEXT,
  "filling-in": FILLING_IN,
  "guardian-change": GUARDIAN_CHANGE_TEXT,
  error: "No pudimos guardar los datos. Inténtalo de nuevo.",
};

export const CONTACT_NOTE = "La deportista verá el cambio en Mi cuenta. La fecha de nacimiento solo la cambia ella.";
export const EMERGENCY_NOTE = "La deportista verá el cambio en Mi cuenta, y sus entrenadores también ven este contacto.";
export const FIRST_LOGIN_NOTE = "La deportista revisará estos datos en su primer ingreso.";
export const GUARDIAN_NOTE =
  "Del acudiente que aceptó los términos solo corriges el celular. Si ahora es otra persona, usa Cambiar acudiente principal. El segundo lo puedes agregar, cambiar o quitar.";
export const FIRST_GUARDIAN_NOTE =
  "De este acudiente solo corriges el celular. Quien acepte los términos en el primer ingreso escribe su nombre y queda como acudiente.";

/** Only the data of the section on screen reaches the browser. */
export type CorrectionData = {
  [S in ContactSection]: { section: S; values: SectionValues[S]; seen: Seen } & (S extends "acudiente"
    ? { main: SavedGuardian; isWaiting: boolean }
    : unknown);
}[ContactSection];

/** Before her first login nothing is required yet, but an address that is there goes complete. */
function OptionalAddressFields(form: FieldsProps<ContactCorrection>) {
  const { hasAddress } = form.values;
  return (
    <>
      {hasAddress ? (
        <ContactStepFields {...form} />
      ) : (
        <FieldGrid>
          <PhoneField name="phone" form={form} />
        </FieldGrid>
      )}
      <button
        type="button"
        onClick={() => form.onChange("hasAddress", !hasAddress)}
        className={cn(secondaryButton, "w-full")}
      >
        {hasAddress ? "Quitar dirección" : "Agregar dirección"}
      </button>
    </>
  );
}

export function ContactCorrectionForm({
  data,
  isComplete,
  backHref,
  saveAction,
}: {
  data: CorrectionData;
  /** She finished her first login: what is required cannot be left empty. */
  isComplete: boolean;
  backHref: string;
  saveAction: (values: unknown, seen: Seen) => Promise<AccountResult>;
}) {
  const { section, seen } = data;
  const shared = {
    title: SECTION_TITLE[section],
    words: WORDS,
    version: seen,
    parse: (values: unknown) => parseContactChange(section, values, { addressRequired: isComplete }),
    saveAction: (values: unknown) => saveAction(values, seen),
    backHref,
  };
  switch (section) {
    case "contacto":
      return (
        <AccountForm {...shared} note={isComplete ? CONTACT_NOTE : FIRST_LOGIN_NOTE} initial={data.values}>
          {(form) => (isComplete ? <ContactStepFields {...form} /> : <OptionalAddressFields {...form} />)}
        </AccountForm>
      );
    case "acudiente":
      return (
        <AccountForm
          {...shared}
          note={data.isWaiting ? GUARDIAN_CHANGE_TEXT : isComplete ? GUARDIAN_NOTE : FIRST_GUARDIAN_NOTE}
          initial={data.values}
        >
          {(form) => <GuardianStepFields {...form} main={data.main} isWaiting={data.isWaiting} />}
        </AccountForm>
      );
    case "emergencia":
      return (
        <AccountForm {...shared} note={isComplete ? EMERGENCY_NOTE : FIRST_LOGIN_NOTE} initial={data.values}>
          {(form) => <EmergencyStepFields {...form} />}
        </AccountForm>
      );
  }
}
