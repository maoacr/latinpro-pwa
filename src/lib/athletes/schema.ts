import { z } from "zod";

import {
  IDENTITY_MESSAGES,
  type IdentityFormValues,
  firstErrors,
  identityShape,
} from "@/lib/accounts/identity-schema";

/*
 * Create-athlete form (S7; ADR-0006, ADR-0009, ADR-0021, ADR-0036).
 *
 * Required: first name, first surname, document type (CC | TI) and number. Second
 * name and second surname are optional. "Es adulta" defaults to false (every athlete
 * is a minor unless the admin marks her as an adult, ADR-0021). The enrollment
 * (discipline, modality, level) is optional as a whole; when given, competitive needs
 * a level 1-5 and recreational has none (ADR-0009), and the group of that enrollment can
 * be chosen too: its schedule sets the first-month charge (ADR-0037 L59). Shared by the client form (inline
 * validation) and the server (the source of truth).
 */

export {
  DOC_TYPES,
  DOC_TYPE_LABEL,
  type DocType,
  optionalName,
  requiredName,
} from "@/lib/accounts/identity-schema";

export const MODALITIES = ["competitive", "recreational"] as const;
export type Modality = (typeof MODALITIES)[number];

export const MODALITY_LABEL: Record<Modality, string> = {
  competitive: "Competitivo",
  recreational: "Recreativo",
};

export const LEVELS = [1, 2, 3, 4, 5] as const;

export const ATHLETE_MESSAGES = {
  ...IDENTITY_MESSAGES,
  disciplineRequired: "Elige la disciplina.",
  disciplineInactive: "Elige una disciplina activa.",
  modalityRequired: "Elige la modalidad.",
  levelRequired: "Elige el nivel.",
  groupRequired: "Elige el grupo.",
  groupMismatch: "Elige un grupo de esta disciplina, modalidad y nivel.",
  duplicate: "Ya existe una deportista con este tipo y número de documento.",
} as const;

/** Raw values of the form (strings from the inputs, boolean from the checkbox). */
export type AthleteFormValues = IdentityFormValues & {
  isAdult: boolean;
  disciplineId: string;
  modality: string;
  level: string;
  groupId: string;
};

export type AthleteField = keyof AthleteFormValues;
export type AthleteFieldErrors = Partial<Record<AthleteField, string>>;

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const athleteSchema = z
  .object({
    ...identityShape,
    isAdult: z.boolean().optional().default(false),
    disciplineId: z.string().trim().optional().default(""),
    modality: z.string().trim().optional().default(""),
    level: z.string().trim().optional().default(""),
    groupId: z.string().trim().optional().default(""),
  })
  .superRefine((value, ctx) => {
    const hasDiscipline = value.disciplineId !== "";
    const hasModality = value.modality !== "";
    if (!hasDiscipline && !hasModality) return;

    if (!UUID.test(value.disciplineId)) {
      ctx.addIssue({
        code: "custom",
        path: ["disciplineId"],
        message: ATHLETE_MESSAGES.disciplineRequired,
      });
    }
    if (!(MODALITIES as readonly string[]).includes(value.modality)) {
      ctx.addIssue({ code: "custom", path: ["modality"], message: ATHLETE_MESSAGES.modalityRequired });
      return;
    }
    if (value.modality === "competitive" && !/^[1-5]$/.test(value.level)) {
      ctx.addIssue({ code: "custom", path: ["level"], message: ATHLETE_MESSAGES.levelRequired });
    }
    if (value.groupId !== "" && !UUID.test(value.groupId)) {
      ctx.addIssue({ code: "custom", path: ["groupId"], message: ATHLETE_MESSAGES.groupMismatch });
    }
  })
  .transform((value) => ({
    firstName: value.firstName,
    secondName: value.secondName,
    firstSurname: value.firstSurname,
    secondSurname: value.secondSurname,
    docType: value.docType,
    docNumber: value.docNumber,
    isAdult: value.isAdult,
    enrollments:
      value.disciplineId === ""
        ? []
        : [
            {
              disciplineId: value.disciplineId,
              modality: value.modality as Modality,
              level: value.modality === "competitive" ? Number(value.level) : null,
            },
          ],
    groupId: value.disciplineId === "" || value.groupId === "" ? null : value.groupId,
  }));

export type AthleteInput = z.output<typeof athleteSchema>;

/** Outcome of the create action, shaped to what the form renders. */
export type CreateAthleteResult =
  | { status: "created"; username: string }
  | { status: "invalid"; fieldErrors: AthleteFieldErrors }
  | { status: "duplicate" }
  | { status: "forbidden" }
  | { status: "error" };

export type CreateAthleteAction = (values: AthleteFormValues) => Promise<CreateAthleteResult>;

export function parseAthleteForm(values: unknown) {
  return athleteSchema.safeParse(values);
}

/** First message per field, keyed by the form field name. */
export function athleteFieldErrors(error: z.ZodError): AthleteFieldErrors {
  return firstErrors<AthleteField>(error);
}
