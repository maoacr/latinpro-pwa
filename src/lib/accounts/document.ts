import { z } from "zod";

import type { AppRole } from "@/lib/auth/roles";

import { ADULT_DOC_TYPES, DOC_TYPES, DOC_TYPE_NAME, type DocType } from "./doc-types";
import { type AccountIdentity, type IdentityFormValues, identityShape } from "./identity-schema";

/*
 * "Corregir documento" (ADR-0006, ADR-0007, L86, L97), shared by the form and the server: the type
 * and the number of an account that already exists, with the rules of the registration. The
 * number is also the password, so the person signs in with the new one.
 */

export const DOCUMENT_FIELDS = ["docType", "docNumber"] as const satisfies ReadonlyArray<keyof IdentityFormValues>;
export type DocumentField = (typeof DOCUMENT_FIELDS)[number];
export type DocumentFormValues = Pick<IdentityFormValues, DocumentField>;
export type AccountDocument = Pick<AccountIdentity, DocumentField>;
export type DocumentFieldErrors = Partial<Record<DocumentField, string>>;

/** Who can have her document corrected: everybody, and an admin only by another one (L97). */
export type DocumentRole = AppRole;

/** Only an athlete can have an RC (L83). */
export const ROLE_DOC_TYPES: Record<DocumentRole, readonly DocType[]> = {
  athlete: DOC_TYPES,
  coach: ADULT_DOC_TYPES,
  admin: ADULT_DOC_TYPES,
};

const documentSchema = (docTypes: readonly [DocType, ...DocType[]]) =>
  z.object(identityShape(docTypes)).pick({ docType: true, docNumber: true });

const adultDocument = documentSchema(ADULT_DOC_TYPES);
const SCHEMAS = { athlete: documentSchema(DOC_TYPES), coach: adultDocument, admin: adultDocument };

export function parseDocument(role: DocumentRole, values: unknown) {
  return SCHEMAS[role].safeParse(values);
}

/** "Tarjeta de identidad · 1072345678". */
export function documentText({ docType, docNumber }: AccountDocument): string {
  return `${DOC_TYPE_NAME[docType]} · ${docNumber}`;
}

export type CorrectDocumentResult =
  | { status: "saved" }
  | { status: "invalid"; fieldErrors: DocumentFieldErrors }
  | { status: "duplicate" }
  | { status: "not-found" }
  | { status: "forbidden" }
  | { status: "error" };

export type CorrectDocumentAction = (values: DocumentFormValues) => Promise<CorrectDocumentResult>;
