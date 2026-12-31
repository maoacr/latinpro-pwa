import { z } from "zod";

import { ADULT_DOC_TYPES } from "@/lib/accounts/doc-types";
import {
  type IdentityFormValues,
  firstErrors,
  identityShape,
} from "@/lib/accounts/identity-schema";

/*
 * Coach forms, shared by the client and the server (the source of truth):
 *
 * - "Nuevo entrenador" (ADR-0006): registered the same way as an athlete, with the identity
 *   fields only, and always an adult ("Los entrenadores siempre son adultos."), so without
 *   "Registro civil" (L83).
 * - "Editar entrenador": the names only, as in the athlete's profile. The username and the
 *   document, which is the password, stay as they are (ADR-0006, ADR-0007).
 */

export const COACHES_PATH = "/admin/entrenadores";
export const NEW_COACH_PATH = `${COACHES_PATH}/nuevo`;
export const coachPath = (id: string) => `${COACHES_PATH}/${id}`;

/** The document may belong to an athlete or an admin, so it names no role. */
export const COACH_DUPLICATE = "Ya existe una cuenta con este tipo y número de documento.";

export type CoachFormValues = IdentityFormValues;
export type CoachField = keyof CoachFormValues;
export type CoachFieldErrors = Partial<Record<CoachField, string>>;

export const COACH_NAME_FIELDS = ["firstName", "secondName", "firstSurname", "secondSurname"] as const;
export type CoachNameField = (typeof COACH_NAME_FIELDS)[number];
export type CoachNameValues = Pick<IdentityFormValues, CoachNameField>;

const coachSchema = z.object(identityShape(ADULT_DOC_TYPES));
const coachNamesSchema = coachSchema.omit({ docType: true, docNumber: true });

export function parseCoachForm(values: unknown) {
  return coachSchema.safeParse(values);
}

export function parseCoachNames(values: unknown) {
  return coachNamesSchema.safeParse(values);
}

export function coachFieldErrors(error: z.ZodError): CoachFieldErrors {
  return firstErrors<CoachField>(error);
}

/** Outcome of the create action, shaped to what the form renders. */
export type CreateCoachResult =
  | { status: "created"; username: string; /** The account exists, but its photo was not saved. */ photoFailed?: true }
  | { status: "invalid"; fieldErrors: CoachFieldErrors }
  | { status: "duplicate" }
  | { status: "forbidden" }
  | { status: "error" };

export type CreateCoachAction = (values: CoachFormValues, photo?: FormData) => Promise<CreateCoachResult>;

export type UpdateCoachResult =
  | { status: "saved" }
  | { status: "invalid"; fieldErrors: CoachFieldErrors }
  | { status: "not-found" }
  | { status: "forbidden" }
  | { status: "error" };

export type UpdateCoachAction = (values: CoachNameValues) => Promise<UpdateCoachResult>;
