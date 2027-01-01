import {
  type ContactSection,
  type ContactValues,
  type EmergencyValues,
  type FieldErrors,
  type GuardianValues,
  type ParsedGuardianContact,
  type ParsedStep,
  parseGuardianContact,
  parseStep,
  phone,
} from "./schema";

/*
 * Change of a section that the athlete and an admin share (ADR-0035, ADR-0036), with the rules of the
 * first login (ADR-0022). Shared by the forms and the server.
 */

/** The contact as an admin corrects it: before her first login, the address may still be missing. */
export type ContactCorrection = ContactValues & { hasAddress: boolean };

export type SectionValues = {
  contacto: ContactCorrection;
  acudiente: GuardianValues;
  emergencia: EmergencyValues;
};

export type ContactChange =
  /** Without an address, none stays saved. */
  | { section: "contacto"; data: ParsedStep["contacto"] | { phone: string | null } }
  | { section: "emergencia"; data: ParsedStep["emergencia"] }
  | { section: "acudiente"; data: ParsedGuardianContact };

export type ParsedChange = { success: true; data: ContactChange } | { success: false; fieldErrors: FieldErrors<string> };

const hasNoAddress = (values: unknown) =>
  typeof values === "object" && values !== null && "hasAddress" in values && values.hasAddress === false;

/** `addressRequired`: she finished her first login, so her address can change but not go missing. */
export function parseContactChange(
  section: ContactSection,
  values: unknown,
  { addressRequired }: { addressRequired: boolean },
): ParsedChange {
  switch (section) {
    case "contacto": {
      if (!addressRequired && hasNoAddress(values)) {
        const mobile = phone(null).safeParse((values as { phone?: unknown }).phone);
        return mobile.success
          ? { success: true, data: { section, data: { phone: mobile.data } } }
          : { success: false, fieldErrors: { phone: mobile.error.issues[0].message } };
      }
      const parsed = parseStep(section, values);
      return parsed.success ? { success: true, data: { section, data: parsed.data } } : parsed;
    }
    case "emergencia": {
      const parsed = parseStep(section, values);
      return parsed.success ? { success: true, data: { section, data: parsed.data } } : parsed;
    }
    case "acudiente": {
      const parsed = parseGuardianContact(values);
      return parsed.success ? { success: true, data: { section, data: parsed.data } } : parsed;
    }
  }
}
