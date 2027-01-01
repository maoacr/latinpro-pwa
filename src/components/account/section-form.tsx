"use client";

import { note } from "@/components/admin/athletes/styles";
import {
  ContactStepFields,
  EmergencyStepFields,
  GuardianStepFields,
  IdentityStepFields,
} from "@/components/onboarding/data-fields";
import { HEALTH_NOTE, HealthStepFields } from "@/components/onboarding/health-fields";
import { ACCOUNT_PATH } from "@/lib/accounts/account-paths";
import type { AccountResult } from "@/lib/accounts/account-schema";
import type { Seen } from "@/lib/onboarding/contact-data";
import type { ProfileIdentity, SavedGuardian } from "@/lib/onboarding/personal-data";
import { type DataStep, type StepValues, bogotaToday, parseGuardianContact, parseStep } from "@/lib/onboarding/schema";
import { contradictsMinorMark } from "@/lib/people/age";

import { AccountForm, GUARDIAN_CHANGE_TEXT } from "./account-form";
import { REVIEW_NOTE, SECTION_TITLE } from "./words";

/*
 * Forms of the data of the athlete in "Mi cuenta" (ADR-0035), with the fields and the rules of the
 * first login (ADR-0022). Two differences: she sees that a birth date will be reviewed, and the
 * guardian who accepted the terms only changes her phone (ADR-0021).
 */

export const mismatchNote = (isMinor: boolean) =>
  `Esta fecha no coincide con tu registro como ${isMinor ? "menor" : "mayor"} de edad. ${REVIEW_NOTE}`;
export const GUARDIAN_NOTE =
  "El acudiente que aceptó los términos no se cambia desde aquí. Si ya no es la misma persona, pídele el cambio a la academia.";

/** What each section needs besides its values. */
type SectionExtras = {
  identidad: { profile: ProfileIdentity; isMinor: boolean };
  contacto: unknown;
  acudiente: { main: SavedGuardian | null; isWaiting: boolean };
  emergencia: unknown;
  salud: { birthDate: string | null };
};

/** Only the data of the section on screen reaches the browser. */
export type SectionData = {
  [S in DataStep]: { section: S; values: StepValues[S]; seen: Seen } & SectionExtras[S];
}[DataStep];

export type SectionFormProps = {
  data: SectionData;
  saveAction: (section: DataStep, values: unknown, seen: Seen) => Promise<AccountResult>;
};

export function SectionForm({ data, saveAction }: SectionFormProps) {
  const { seen } = data;
  const shared = {
    title: SECTION_TITLE[data.section],
    version: seen,
    saveAction: (values: unknown) => saveAction(data.section, values, seen),
    backHref: ACCOUNT_PATH.athlete,
  };
  switch (data.section) {
    case "identidad": {
      const { profile, isMinor } = data;
      const isReviewed = (birthDate: string) => contradictsMinorMark(birthDate, isMinor, bogotaToday());
      return (
        <AccountForm
          {...shared}
          initial={data.values}
          parse={(values) => parseStep("identidad", values)}
          afterSaving={({ birthDate }) => (isReviewed(birthDate) ? REVIEW_NOTE : undefined)}
        >
          {(form) => (
            <>
              <IdentityStepFields {...form} profile={profile} />
              <div role="status">
                {isReviewed(form.values.birthDate) ? <p className={`${note} m-0`}>{mismatchNote(isMinor)}</p> : null}
              </div>
            </>
          )}
        </AccountForm>
      );
    }
    case "contacto":
      return (
        <AccountForm {...shared} initial={data.values} parse={(values) => parseStep("contacto", values)}>
          {(form) => <ContactStepFields {...form} />}
        </AccountForm>
      );
    case "acudiente": {
      const { main, isWaiting } = data;
      return (
        <AccountForm
          {...shared}
          note={isWaiting ? GUARDIAN_CHANGE_TEXT : main ? GUARDIAN_NOTE : undefined}
          initial={data.values}
          parse={(values) => (main ? parseGuardianContact(values) : parseStep("acudiente", values))}
        >
          {(form) => <GuardianStepFields {...form} main={main} isWaiting={isWaiting} />}
        </AccountForm>
      );
    }
    case "emergencia":
      return (
        <AccountForm {...shared} initial={data.values} parse={(values) => parseStep("emergencia", values)}>
          {(form) => <EmergencyStepFields {...form} />}
        </AccountForm>
      );
    case "salud": {
      const { birthDate } = data;
      return (
        <AccountForm
          {...shared}
          note={HEALTH_NOTE}
          initial={data.values}
          parse={(values) => parseStep("salud", values, bogotaToday(), birthDate)}
        >
          {(form) => <HealthStepFields {...form} birthDate={birthDate} />}
        </AccountForm>
      );
    }
  }
}
