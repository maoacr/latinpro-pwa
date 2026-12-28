import { z } from "zod";

import type { AthleteStatus } from "./filters";
import {
  ATHLETE_MESSAGES,
  type DocType,
  MODALITIES,
  type Modality,
  UUID,
  optionalName,
  requiredName,
} from "./schema";

/*
 * Admin athlete profile forms (S8; ADR-0006, ADR-0009, ADR-0036). Shared by the client
 * forms (inline validation) and the server operations (the source of truth).
 *
 * - Details: names and "Es adulta" only. Username and document stay read-only
 *   (ADR-0006, ADR-0035), so they are not part of the schema.
 * - Enrollment: discipline + modality + level (1-5 for competitive, none for
 *   recreational, ADR-0009).
 * - Status: "Inactiva" and "Retirada" need a reason (ADR-0036); "Retirar" also needs
 *   the typed confirmation (destructive, ADR-0014/ADR-0033).
 */

export const STATUS_LABEL: Record<AthleteStatus, string> = {
  active: "Activa",
  inactive: "Inactiva",
  retired: "Retirada",
};

export const DOC_TYPE_NAME: Record<DocType, string> = {
  CC: "Cédula de ciudadanía",
  TI: "Tarjeta de identidad",
};

export const RETIRE_CONFIRMATION = "RETIRAR";

const MAX_REASON = 300;

export const PROFILE_MESSAGES = {
  reasonRequired: "Escribe el motivo.",
  reasonTooLong: `Escribe máximo ${MAX_REASON} caracteres.`,
  confirmationRequired: `Escribe ${RETIRE_CONFIRMATION} para confirmar.`,
  enrollmentDuplicate: "La deportista ya tiene esta modalidad en esta disciplina.",
} as const;

export type DetailsFormValues = {
  firstName: string;
  secondName: string;
  firstSurname: string;
  secondSurname: string;
  isAdult: boolean;
};

export type EnrollmentFormValues = { disciplineId: string; modality: string; level: string };
export type EnrollmentChangeValues = { modality: string; level: string };
export type InactivateFormValues = { reason: string };
export type RetireFormValues = { reason: string; confirmation: string };

export type ProfileFieldErrors = Partial<Record<string, string>>;

const detailsSchema = z.object({
  firstName: requiredName(ATHLETE_MESSAGES.firstNameRequired),
  secondName: optionalName,
  firstSurname: requiredName(ATHLETE_MESSAGES.firstSurnameRequired),
  secondSurname: optionalName,
  isAdult: z.boolean().optional().default(false),
});

const modalityAndLevel = z
  .object({
    modality: z.string().trim().optional().default(""),
    level: z.string().trim().optional().default(""),
  })
  .superRefine((value, ctx) => {
    if (!(MODALITIES as readonly string[]).includes(value.modality)) {
      ctx.addIssue({ code: "custom", path: ["modality"], message: ATHLETE_MESSAGES.modalityRequired });
      return;
    }
    if (value.modality === "competitive" && !/^[1-5]$/.test(value.level)) {
      ctx.addIssue({ code: "custom", path: ["level"], message: ATHLETE_MESSAGES.levelRequired });
    }
  })
  .transform((value) => ({
    modality: value.modality as Modality,
    level: value.modality === "competitive" ? Number(value.level) : null,
  }));

const enrollmentSchema = z
  .object({
    disciplineId: z.string().trim().optional().default(""),
    modality: z.string().trim().optional().default(""),
    level: z.string().trim().optional().default(""),
  })
  .superRefine((value, ctx) => {
    if (!UUID.test(value.disciplineId)) {
      ctx.addIssue({
        code: "custom",
        path: ["disciplineId"],
        message: ATHLETE_MESSAGES.disciplineRequired,
      });
    }
    const rest = modalityAndLevel.safeParse(value);
    if (!rest.success) for (const issue of rest.error.issues) ctx.addIssue({ ...issue, code: "custom" });
  })
  .transform((value) => ({ disciplineId: value.disciplineId, ...modalityAndLevel.parse(value) }));

const reason = z
  .string({ error: PROFILE_MESSAGES.reasonRequired })
  .trim()
  .min(1, { error: PROFILE_MESSAGES.reasonRequired })
  .max(MAX_REASON, { error: PROFILE_MESSAGES.reasonTooLong });

const inactivateSchema = z.object({ reason });

const retireSchema = z
  .object({
    reason,
    confirmation: z
      .string({ error: PROFILE_MESSAGES.confirmationRequired })
      .trim()
      .refine((value) => value === RETIRE_CONFIRMATION, {
        error: PROFILE_MESSAGES.confirmationRequired,
      }),
  })
  .transform((value) => ({ reason: value.reason }));

export type DetailsInput = z.output<typeof detailsSchema>;
export type EnrollmentInput = z.output<typeof enrollmentSchema>;
export type EnrollmentChangeInput = z.output<typeof modalityAndLevel>;

export function parseDetailsForm(values: unknown) {
  return detailsSchema.safeParse(values);
}

export function parseEnrollmentForm(values: unknown) {
  return enrollmentSchema.safeParse(values);
}

export function parseEnrollmentChange(values: unknown) {
  return modalityAndLevel.safeParse(values);
}

export function parseInactivateForm(values: unknown) {
  return inactivateSchema.safeParse(values);
}

export function parseRetireForm(values: unknown) {
  return retireSchema.safeParse(values);
}

/** First message per field, keyed by the form field name. */
export function profileFieldErrors(error: z.ZodError): ProfileFieldErrors {
  const errors: ProfileFieldErrors = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (typeof field === "string" && !errors[field]) errors[field] = issue.message;
  }
  return errors;
}

/** Outcome of every profile operation, shaped to what the forms render. */
export type ProfileActionResult =
  | { status: "saved" }
  | { status: "invalid"; fieldErrors: ProfileFieldErrors }
  | { status: "duplicate" }
  | { status: "conflict" }
  | { status: "not-found" }
  | { status: "forbidden" }
  | { status: "error" };
