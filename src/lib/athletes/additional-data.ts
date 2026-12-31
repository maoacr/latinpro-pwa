import { z } from "zod";

import { EMPTY_ADDRESS } from "@/lib/address/address";
import {
  type EmergencyValues,
  type FieldErrors,
  type GuardianValues,
  type HomeValues,
  type ParsedStep,
  bogotaToday,
  parseStep,
  phone,
} from "@/lib/onboarding/schema";

/*
 * "Datos adicionales (opcional)" of "Nueva deportista" (ADR-0036): what the academy already knows,
 * with the fields and the rules of her first login (ADR-0022). Nothing is required, but a group
 * that is added (address, guardian, emergency) goes complete, so she finds nothing half written.
 *
 * Health is not here: it is sensitive data, and her authorization comes with the terms, which only
 * she or her guardian accept (ADR-0021). Shared by the form and the server.
 */

export type AdditionalData = {
  birthDate: string;
  phone: string;
  /** Null: the group was not added. */
  home: HomeValues | null;
  /** Only for minors. */
  guardian: GuardianValues | null;
  emergency: EmergencyValues | null;
};

export const NO_ADDITIONAL_DATA: AdditionalData = {
  birthDate: "",
  phone: "",
  home: null,
  guardian: null,
  emergency: null,
};

export const EMPTY_HOME: HomeValues = { ...EMPTY_ADDRESS, neighborhood: "", city: "" };

export type PersonalErrors = FieldErrors<"birthDate" | "phone">;

export type AdditionalErrors = {
  personal?: PersonalErrors;
  home?: FieldErrors<string>;
  guardian?: FieldErrors<string>;
  emergency?: FieldErrors<string>;
};
export type AdditionalGroup = keyof AdditionalErrors;

export type ParsedAdditionalData = {
  birthDate: string | null;
  phone: string | null;
  home: Omit<ParsedStep["contacto"], "phone"> | null;
  guardian: ParsedStep["acudiente"] | null;
  emergency: ParsedStep["emergencia"] | null;
};

const shape = z.object({
  birthDate: z.string().default(""),
  phone: z.string().default(""),
  home: z.record(z.string(), z.unknown()).nullable().default(null),
  guardian: z.record(z.string(), z.unknown()).nullable().default(null),
  emergency: z.record(z.string(), z.unknown()).nullable().default(null),
});

type Parsed =
  /** Null when there is nothing to save. */
  | { success: true; data: ParsedAdditionalData | null }
  | { success: false; errors: AdditionalErrors };

export function parseAdditionalData(values: unknown, isMinor: boolean, today = bogotaToday()): Parsed {
  const raw = shape.safeParse(values ?? {});
  if (!raw.success) return { success: false, errors: {} };
  const { birthDate, phone: phoneValue, home, guardian, emergency } = raw.data;

  const birth = birthDate.trim() ? parseStep("identidad", { birthDate }, today) : null;
  const mobile = phone(null).safeParse(phoneValue);
  const homeStep = home && parseStep("contacto", { ...home, phone: "" });
  const guardianStep = isMinor && guardian ? parseStep("acudiente", guardian) : null;
  const emergencyStep = emergency && parseStep("emergencia", emergency);

  const errors: AdditionalErrors = {};
  if (birth?.success === false || !mobile.success) {
    errors.personal = {
      ...(birth?.success === false ? { birthDate: birth.fieldErrors.birthDate } : {}),
      ...(mobile.success ? {} : { phone: mobile.error.issues[0].message }),
    };
  }
  if (homeStep?.success === false) errors.home = homeStep.fieldErrors;
  if (guardianStep?.success === false) errors.guardian = guardianStep.fieldErrors;
  if (emergencyStep?.success === false) errors.emergency = emergencyStep.fieldErrors;
  if (Object.keys(errors).length) return { success: false, errors };

  const data: ParsedAdditionalData = {
    birthDate: birth?.success ? birth.data.birthDate : null,
    phone: mobile.data ?? null,
    home: homeStep?.success ? homeStep.data : null,
    guardian: guardianStep?.success ? guardianStep.data : null,
    emergency: emergencyStep?.success ? emergencyStep.data : null,
  };
  return { success: true, data: Object.values(data).some((value) => value !== null) ? data : null };
}
