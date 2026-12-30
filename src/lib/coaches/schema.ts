import { z } from "zod";

import {
  type IdentityFormValues,
  firstErrors,
  identityShape,
} from "@/lib/accounts/identity-schema";

/*
 * "Nuevo entrenador" form (ADR-0006): a coach is registered the same way as an athlete,
 * with the identity fields only, and is always an adult ("Los entrenadores siempre son
 * adultos."). Shared by the client form and the server (the source of truth).
 */

export const COACHES_PATH = "/admin/entrenadores";
export const NEW_COACH_PATH = `${COACHES_PATH}/nuevo`;

/** The document may belong to an athlete or an admin, so it names no role. */
export const COACH_DUPLICATE = "Ya existe una cuenta con este tipo y número de documento.";

export type CoachFormValues = IdentityFormValues;
export type CoachField = keyof CoachFormValues;
export type CoachFieldErrors = Partial<Record<CoachField, string>>;

const coachSchema = z.object(identityShape);

export function parseCoachForm(values: unknown) {
  return coachSchema.safeParse(values);
}

export function coachFieldErrors(error: z.ZodError): CoachFieldErrors {
  return firstErrors<CoachField>(error);
}

/** Outcome of the create action, shaped to what the form renders. */
export type CreateCoachResult =
  | { status: "created"; username: string }
  | { status: "invalid"; fieldErrors: CoachFieldErrors }
  | { status: "duplicate" }
  | { status: "forbidden" }
  | { status: "error" };

export type CreateCoachAction = (values: CoachFormValues) => Promise<CreateCoachResult>;
