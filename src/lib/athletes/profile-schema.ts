import { z } from "zod";

import { MODALITIES, type Modality, parseLevel } from "@/lib/training/scope";

import type { AthleteStatus } from "./filters";
import { formatEffectiveDate, isIsoDate } from "./level-history";
import {
  ATHLETE_MESSAGES,
  type DocType,
  UUID,
  optionalName,
  requiredName,
} from "./schema";
import { type StatusReasonKind, isStatusReasonKind } from "./status-reasons";

/*
 * Admin athlete profile forms (S8; ADR-0006, ADR-0009, ADR-0036). Shared by the client
 * forms (inline validation) and the server operations (the source of truth).
 *
 * - Details: names and "Es adulta" only. Username and document stay read-only
 *   (ADR-0006, ADR-0035), so they are not part of the schema.
 * - Enrollment: discipline + modality + level (Prenivel or 1-5 for competitive, none for
 *   recreational, ADR-0009, L65).
 * - Level change: modality + level and the "Aplica desde" date, past or future
 *   (S10, ADR-0036), never earlier than the athlete's registration date (S11).
 * - Group: one of the enrollment's discipline, modality and level (ADR-0037 L59).
 * - Status: "Inactiva" and "Retirada" pick a reason from the list; "Otro" needs its
 *   free text (S10, ADR-0036); "Retirar" also needs the typed confirmation
 *   (destructive, ADR-0014/ADR-0033).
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
  reasonKindRequired: "Selecciona un motivo.",
  reasonRequired: "Escribe el motivo.",
  reasonTooLong: `Escribe máximo ${MAX_REASON} caracteres.`,
  confirmationRequired: `Escribe ${RETIRE_CONFIRMATION} para confirmar.`,
  enrollmentDuplicate: "La deportista ya tiene esta modalidad en esta disciplina.",
  effectiveFromRequired: "Elige desde qué fecha aplica el cambio.",
} as const;

/** "Aplica desde" earlier than the registration date (S11, ADR-0036 L56). */
export function effectiveFromBeforeRegistration(registeredOn: string): string {
  return `La fecha no puede ser anterior al alta de la deportista: ${formatEffectiveDate(registeredOn)}.`;
}

export type DetailsFormValues = {
  firstName: string;
  secondName: string;
  firstSurname: string;
  secondSurname: string;
  isAdult: boolean;
};

export type EnrollmentFormValues = { disciplineId: string; modality: string; level: string };
export type EnrollmentChangeValues = { modality: string; level: string; effectiveFrom: string };
export type InactivateFormValues = { reasonKind: string; reasonText: string };
export type GroupFormValues = { groupId: string };
export type RetireFormValues = { reasonKind: string; reasonText: string; confirmation: string };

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
    if (value.modality === "competitive" && parseLevel(value.level) === null) {
      ctx.addIssue({ code: "custom", path: ["level"], message: ATHLETE_MESSAGES.levelRequired });
    }
  })
  .transform((value) => ({
    modality: value.modality as Modality,
    level: value.modality === "competitive" ? parseLevel(value.level) : null,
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

const enrollmentChangeSchema = z
  .object({
    modality: z.string().trim().optional().default(""),
    level: z.string().trim().optional().default(""),
    effectiveFrom: z.string().trim().optional().default(""),
  })
  .superRefine((value, ctx) => {
    const rest = modalityAndLevel.safeParse(value);
    if (!rest.success) for (const issue of rest.error.issues) ctx.addIssue({ ...issue, code: "custom" });
    if (!isIsoDate(value.effectiveFrom)) {
      ctx.addIssue({
        code: "custom",
        path: ["effectiveFrom"],
        message: PROFILE_MESSAGES.effectiveFromRequired,
      });
    }
  })
  .transform((value) => ({ ...modalityAndLevel.parse(value), effectiveFrom: value.effectiveFrom }));

const groupSchema = z.object({
  groupId: z.string({ error: ATHLETE_MESSAGES.groupRequired }).regex(UUID, { error: ATHLETE_MESSAGES.groupRequired }),
});

const text = z.string().optional().default("");

const reasonFields = {
  reasonKind: z.string().trim().optional().default(""),
  reasonText: text,
};

type ReasonValues = { reasonKind: string; reasonText: string };

/** Listed reason required; "Otro" also needs its free text (1-300 characters). */
function checkReason(value: ReasonValues, ctx: z.RefinementCtx) {
  if (!isStatusReasonKind(value.reasonKind)) {
    ctx.addIssue({ code: "custom", path: ["reasonKind"], message: PROFILE_MESSAGES.reasonKindRequired });
    return;
  }
  if (value.reasonKind !== "other") return;
  const reason = value.reasonText.trim();
  if (!reason) {
    ctx.addIssue({ code: "custom", path: ["reasonText"], message: PROFILE_MESSAGES.reasonRequired });
  } else if (reason.length > MAX_REASON) {
    ctx.addIssue({ code: "custom", path: ["reasonText"], message: PROFILE_MESSAGES.reasonTooLong });
  }
}

/** Stored shape: the kind, and the free text only for "Otro". */
function toReason(value: ReasonValues): StatusReasonInput {
  const reasonKind = value.reasonKind as StatusReasonKind;
  return { reasonKind, reason: reasonKind === "other" ? value.reasonText.trim() : null };
}

export type StatusReasonInput = { reasonKind: StatusReasonKind; reason: string | null };

const inactivateSchema = z.object(reasonFields).superRefine(checkReason).transform(toReason);

const retireSchema = z
  .object({ ...reasonFields, confirmation: text })
  .superRefine((value, ctx) => {
    checkReason(value, ctx);
    if (value.confirmation.trim() !== RETIRE_CONFIRMATION) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmation"],
        message: PROFILE_MESSAGES.confirmationRequired,
      });
    }
  })
  .transform(toReason);

export type DetailsInput = z.output<typeof detailsSchema>;
export type EnrollmentInput = z.output<typeof enrollmentSchema>;
export type EnrollmentChangeInput = z.output<typeof enrollmentChangeSchema>;

export function parseDetailsForm(values: unknown) {
  return detailsSchema.safeParse(values);
}

export function parseEnrollmentForm(values: unknown) {
  return enrollmentSchema.safeParse(values);
}

/**
 * Level change; with `registeredOn` (YYYY-MM-DD) the "Aplica desde" date cannot be
 * earlier than the athlete's registration date (S11).
 */
export function parseEnrollmentChange(values: unknown, registeredOn?: string) {
  if (!registeredOn) return enrollmentChangeSchema.safeParse(values);
  return enrollmentChangeSchema
    .superRefine((value, ctx) => {
      if (value.effectiveFrom < registeredOn) {
        ctx.addIssue({
          code: "custom",
          path: ["effectiveFrom"],
          message: effectiveFromBeforeRegistration(registeredOn),
        });
      }
    })
    .safeParse(values);
}

export function parseGroupForm(values: unknown) {
  return groupSchema.safeParse(values);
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
