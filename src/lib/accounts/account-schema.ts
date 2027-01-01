import { z } from "zod";

import type { AppRole } from "@/lib/auth/roles";
import { phone } from "@/lib/onboarding/schema";
import type { PersonNameValues } from "@/lib/people/full-name";

import { IDENTITY_MESSAGES, firstErrors, optionalName, requiredName } from "./identity-schema";

/*
 * What a coach and an admin change in "Mi cuenta" (ADR-0035), shared by the form and the server:
 * their phone, optional, and their names. The academy registers the names, so a coach only fills
 * in the ones that are missing; an admin corrects her own, because nobody else can.
 */

export type StaffRole = Exclude<AppRole, "athlete">;

export type StaffValues = PersonNameValues & { phone: string };

const staffSchema = z.object({
  firstName: requiredName(IDENTITY_MESSAGES.firstNameRequired),
  secondName: optionalName,
  firstSurname: requiredName(IDENTITY_MESSAGES.firstSurnameRequired),
  secondSurname: optionalName,
  phone: phone(null),
});

export type ParsedStaff = z.output<typeof staffSchema>;

export function parseStaff(
  values: unknown,
): { success: true; data: ParsedStaff } | { success: false; fieldErrors: Partial<Record<keyof StaffValues, string>> } {
  const parsed = staffSchema.safeParse(values);
  return parsed.success
    ? { success: true, data: parsed.data }
    : { success: false, fieldErrors: firstErrors(parsed.error) };
}

/** Outcome of saving any form of "Mi cuenta", or of an admin who corrects the data of an athlete. */
export type AccountResult =
  | { status: "saved" }
  | { status: "invalid"; fieldErrors: Record<string, string | undefined> }
  /** Somebody saved the same data while the form was open: nothing was written. */
  | { status: "changed" }
  /** She is filling in her first login, so an admin cannot correct it yet. */
  | { status: "filling-in" }
  /** Another main guardian has to accept, so nobody is added, removed or replaced meanwhile. */
  | { status: "guardian-change" }
  | { status: "error" };
