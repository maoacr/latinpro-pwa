import { z } from "zod";

import { normalizeNamePart } from "@/lib/auth/username";

import type { DocType } from "./doc-types";

/*
 * Identity fields shared by every admin-provisioned account (ADR-0006: a coach is
 * registered "the same way" as an athlete): first name, first surname and document
 * (type + number) are required; second name and second surname are optional. Each form
 * says which document types it takes (doc-types.ts).
 */

export const IDENTITY_MESSAGES = {
  firstNameRequired: "Escribe el primer nombre.",
  firstSurnameRequired: "Escribe el primer apellido.",
  nameLetters: "Escribe al menos una letra.",
  nameTooLong: "Escribe máximo 60 caracteres.",
  docTypeRequired: "Elige el tipo de documento.",
  docNumberRequired: "Escribe el número de documento.",
  docNumberDigits: "Escribe solo números, sin puntos ni espacios.",
  docNumberTooShort: "Revisa el número: tiene menos dígitos de los requeridos.",
  docNumberTooLong: "Revisa el número: tiene más dígitos de los permitidos.",
  /** The other account may be an athlete, a coach or an admin, so it names no role. */
  duplicate: "Ya existe una cuenta con este tipo y número de documento.",
} as const;

/** Raw identity values of a form (strings from the inputs). */
export type IdentityFormValues = {
  firstName: string;
  secondName: string;
  firstSurname: string;
  secondSurname: string;
  docType: string;
  docNumber: string;
};

/** Validated identity of a new account. */
export type AccountIdentity = {
  firstName: string;
  secondName: string | null;
  firstSurname: string;
  secondSurname: string | null;
  docType: DocType;
  docNumber: string;
};

const MAX_NAME = 60;

/** Required name part: trimmed, 1-60 characters, at least one letter. */
export function requiredName(requiredMessage: string) {
  return z
    .string({ error: requiredMessage })
    .trim()
    .min(1, { error: requiredMessage })
    .max(MAX_NAME, { error: IDENTITY_MESSAGES.nameTooLong })
    .refine((value) => normalizeNamePart(value) !== "", { error: IDENTITY_MESSAGES.nameLetters });
}

/** Optional name part: trimmed, up to 60 characters; empty becomes null. */
export const optionalName = z
  .string()
  .trim()
  .max(MAX_NAME, { error: IDENTITY_MESSAGES.nameTooLong })
  .optional()
  .transform((value) => (value ? value : null));

/** Zod shape of the identity fields but the document type, which depends on the role. */
const personShape = {
  firstName: requiredName(IDENTITY_MESSAGES.firstNameRequired),
  secondName: optionalName,
  firstSurname: requiredName(IDENTITY_MESSAGES.firstSurnameRequired),
  secondSurname: optionalName,
  // Digits only, 6 to 15: it is also the password (ADR-0007) and Supabase Auth
  // rejects passwords under 6 characters (same rule as scripts/bootstrap-admin).
  docNumber: z
    .string({ error: IDENTITY_MESSAGES.docNumberRequired })
    .trim()
    .min(1, { error: IDENTITY_MESSAGES.docNumberRequired })
    .regex(/^\d+$/, { error: IDENTITY_MESSAGES.docNumberDigits })
    .min(6, { error: IDENTITY_MESSAGES.docNumberTooShort })
    .max(15, { error: IDENTITY_MESSAGES.docNumberTooLong }),
};

/** Required document type, one of those the form offers. */
export function docTypeField<const Types extends readonly [DocType, ...DocType[]]>(types: Types) {
  return z.enum(types, { error: IDENTITY_MESSAGES.docTypeRequired });
}

/** Zod shape of the identity fields, to spread into the form of each role. */
export function identityShape<const Types extends readonly [DocType, ...DocType[]]>(docTypes: Types) {
  return { ...personShape, docType: docTypeField(docTypes) };
}

/** First message per field, keyed by the form field name. */
export function firstErrors<Field extends string>(error: z.ZodError): Partial<Record<Field, string>> {
  const errors: Partial<Record<Field, string>> = {};
  for (const issue of error.issues) {
    const field = issue.path[0] as Field | undefined;
    if (field && !errors[field]) errors[field] = issue.message;
  }
  return errors;
}
