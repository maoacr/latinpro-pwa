import { z } from "zod";

import { firstErrors, optionalName, requiredName } from "@/lib/accounts/identity-schema";
import type { AccountResult } from "@/lib/accounts/account-schema";
import { type FieldErrors, MESSAGES, OTHER_GUARDIAN, RELATIONSHIPS, phone } from "@/lib/onboarding/schema";
import { EMPTY_NAME, type PersonNameValues } from "@/lib/people/full-name";

/*
 * Another main guardian after the first login (ADR-0021, L102): an admin asks for it, and it happens
 * when that person accepts the terms. Shared by the forms, the screens and the server.
 */

export type Guardian = { id: string; name: string; relationship: string; phone: string; isMain: boolean };

/** What an admin asked for and nobody has accepted yet. */
export type PendingChange = {
  id: string;
  next: { name: string; relationship: string; phone: string };
  /** Who stays as the second guardian. */
  stays: Guardian | null;
  /** Who will not be a guardian any more. */
  leaves: Guardian[];
  /** ISO time of the server. */
  requestedAt: string;
  /** Only an admin reads who asked for it. */
  requestedBy: string | null;
};

type Contact = { name: string; phone: string };

const LIST = new Intl.ListFormat("es-CO", { type: "conjunction" });

/** What happens with the guardians of now: "Marta Gómez queda como segundo acudiente." */
export function outcomeText({ stays, leaves }: Pick<PendingChange, "stays" | "leaves">): string {
  const names = LIST.format(leaves.map(({ name }) => name));
  return [
    stays && `${stays.name} queda como segundo acudiente.`,
    leaves.length === 1 && `${names} deja de ser acudiente.`,
    leaves.length > 1 && `${names} dejan de ser acudientes.`,
  ]
    .filter(Boolean)
    .join(" ");
}

const sameText = (a: string, b: string) => a.trim().toLocaleLowerCase("es-CO") === b.trim().toLocaleLowerCase("es-CO");

/** The emergency contact does not change with the guardians, so somebody has to know that it is one who leaves. */
export const leavesAsEmergency = (leaves: readonly Contact[], emergency: Contact | null): boolean =>
  emergency !== null &&
  leaves.some(({ name, phone }) => phone === emergency.phone || sameText(name, emergency.name));

// ---------------------------------------------------------------------------
// The form of the admin
// ---------------------------------------------------------------------------

export const NOBODY_STAYS = "nobody";

export type ChangeValues = PersonNameValues & {
  /** The registered guardian who will be the main one, or OTHER_GUARDIAN. */
  guardianId: string;
  relationship: string;
  phone: string;
  /** Who stays as the second one, or NOBODY_STAYS. */
  keepId: string;
};
export type ChangeField = keyof ChangeValues;

export const CHANGE_MESSAGES = {
  guardianRequired: "Elige quién será el acudiente principal.",
  keepRequired: "Elige quién queda como segundo acudiente.",
} as const;

/** Nobody is chosen before, but there is nothing to choose when the main one is the only guardian. */
export const emptyChange = (guardians: readonly Guardian[]): ChangeValues => ({
  ...EMPTY_NAME,
  guardianId: guardians.some(({ isMain }) => !isMain) ? "" : OTHER_GUARDIAN,
  relationship: "",
  phone: "",
  keepId: "",
});

const choice = {
  guardianId: z.string().min(1, { error: CHANGE_MESSAGES.guardianRequired }),
  keepId: z.string().min(1, { error: CHANGE_MESSAGES.keepRequired }),
};
const registeredSchema = z.object(choice);
const otherSchema = z.object({
  ...choice,
  firstName: requiredName(MESSAGES.firstNameRequired),
  secondName: optionalName,
  firstSurname: requiredName(MESSAGES.firstSurnameRequired),
  secondSurname: optionalName,
  relationship: z.enum(RELATIONSHIPS, { error: MESSAGES.relationshipRequired }),
  phone: phone(MESSAGES.guardianPhoneRequired),
});

type NewGuardian = Omit<z.output<typeof otherSchema>, keyof typeof choice>;
/** `other`: null when the new main guardian is already registered. */
export type ParsedChange = { guardianId: string | null; keepId: string | null; other: NewGuardian | null };

const isOther = (values: unknown) =>
  typeof values === "object" && values !== null && "guardianId" in values && values.guardianId === OTHER_GUARDIAN;

export function parseChange(
  values: unknown,
): { success: true; data: ParsedChange } | { success: false; fieldErrors: FieldErrors<ChangeField> } {
  if (!isOther(values)) {
    const parsed = registeredSchema.safeParse(values);
    if (!parsed.success) return { success: false, fieldErrors: firstErrors<ChangeField>(parsed.error) };
    return { success: true, data: { guardianId: parsed.data.guardianId, keepId: keepIdOf(parsed.data.keepId), other: null } };
  }
  const parsed = otherSchema.safeParse(values);
  if (!parsed.success) return { success: false, fieldErrors: firstErrors<ChangeField>(parsed.error) };
  const { firstName, secondName, firstSurname, secondSurname, relationship, phone: number, keepId } = parsed.data;
  const other = { firstName, secondName, firstSurname, secondSurname, relationship, phone: number };
  return { success: true, data: { guardianId: null, keepId: keepIdOf(keepId), other } };
}

const keepIdOf = (keepId: string) => (keepId === NOBODY_STAYS ? null : keepId);

/** The guardians of now, as the change that is on the form leaves them. */
export function outcomeOf(guardians: readonly Guardian[], { guardianId, keepId }: Pick<ChangeValues, "guardianId" | "keepId">) {
  const rest = guardians.filter(({ id }) => id !== guardianId);
  return { stays: rest.find(({ id }) => id === keepId) ?? null, leaves: rest.filter(({ id }) => id !== keepId) };
}

/** Outcome of an admin asking for the change; the ones of AccountForm. */
export type RequestResult = Extract<AccountResult, { status: "saved" | "invalid" | "changed" | "error" }>;
/** "accepted": the new guardian was faster, so there is nothing to cancel. */
export type CancelResult = { status: "cancelled" | "accepted" | "error" };
/** Of the new guardian who accepts. "cancelled": an admin took the change back. */
export type AcceptAnswer = "accepted" | "changed" | "cancelled";
