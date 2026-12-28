import { z } from "zod";

import { normalizeNamePart } from "@/lib/auth/username";

/*
 * Create-athlete form (S7; ADR-0006, ADR-0009, ADR-0021, ADR-0036).
 *
 * Required: first name, first surname, document type (CC | TI) and number. Second
 * name and second surname are optional. "Es adulta" defaults to false (every athlete
 * is a minor unless the admin marks her as an adult, ADR-0021). The enrollment
 * (discipline, modality, level) is optional as a whole; when given, competitive needs
 * a level 1-5 and recreational has none (ADR-0009). Shared by the client form (inline
 * validation) and the server (the source of truth).
 */

export const DOC_TYPES = ["CC", "TI"] as const;
export type DocType = (typeof DOC_TYPES)[number];

export const DOC_TYPE_LABEL: Record<DocType, string> = {
  CC: "CC · Cédula de ciudadanía",
  TI: "TI · Tarjeta de identidad",
};

export const MODALITIES = ["competitive", "recreational"] as const;
export type Modality = (typeof MODALITIES)[number];

export const MODALITY_LABEL: Record<Modality, string> = {
  competitive: "Competitivo",
  recreational: "Recreativo",
};

export const LEVELS = [1, 2, 3, 4, 5] as const;

export const ATHLETE_MESSAGES = {
  firstNameRequired: "Escribe el primer nombre.",
  firstSurnameRequired: "Escribe el primer apellido.",
  nameLetters: "Escribe al menos una letra.",
  nameTooLong: "Escribe máximo 60 caracteres.",
  docTypeRequired: "Elige el tipo de documento.",
  docNumberRequired: "Escribe el número de documento.",
  docNumberDigits: "Escribe solo números, sin puntos ni espacios.",
  docNumberTooShort: "Revisa el número: tiene menos dígitos de los requeridos.",
  docNumberTooLong: "Revisa el número: tiene más dígitos de los permitidos.",
  disciplineRequired: "Elige la disciplina.",
  disciplineInactive: "Elige una disciplina activa.",
  modalityRequired: "Elige la modalidad.",
  levelRequired: "Elige el nivel.",
  duplicate: "Ya existe una deportista con este tipo y número de documento.",
} as const;

/** Raw values of the form (strings from the inputs, boolean from the checkbox). */
export type AthleteFormValues = {
  firstName: string;
  secondName: string;
  firstSurname: string;
  secondSurname: string;
  docType: string;
  docNumber: string;
  isAdult: boolean;
  disciplineId: string;
  modality: string;
  level: string;
};

export type AthleteField = keyof AthleteFormValues;
export type AthleteFieldErrors = Partial<Record<AthleteField, string>>;

const MAX_NAME = 60;

/** Required name part: trimmed, 1-60 characters, at least one letter. */
export function requiredName(requiredMessage: string) {
  return z
    .string({ error: requiredMessage })
    .trim()
    .min(1, { error: requiredMessage })
    .max(MAX_NAME, { error: ATHLETE_MESSAGES.nameTooLong })
    .refine((value) => normalizeNamePart(value) !== "", { error: ATHLETE_MESSAGES.nameLetters });
}

/** Optional name part: trimmed, up to 60 characters; empty becomes null. */
export const optionalName = z
  .string()
  .trim()
  .max(MAX_NAME, { error: ATHLETE_MESSAGES.nameTooLong })
  .optional()
  .transform((value) => (value ? value : null));

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const athleteSchema = z
  .object({
    firstName: requiredName(ATHLETE_MESSAGES.firstNameRequired),
    secondName: optionalName,
    firstSurname: requiredName(ATHLETE_MESSAGES.firstSurnameRequired),
    secondSurname: optionalName,
    docType: z.enum(DOC_TYPES, { error: ATHLETE_MESSAGES.docTypeRequired }),
    // Digits only, 6 to 15: it is also the password (ADR-0007) and Supabase Auth
    // rejects passwords under 6 characters (same rule as scripts/bootstrap-admin).
    docNumber: z
      .string({ error: ATHLETE_MESSAGES.docNumberRequired })
      .trim()
      .min(1, { error: ATHLETE_MESSAGES.docNumberRequired })
      .regex(/^\d+$/, { error: ATHLETE_MESSAGES.docNumberDigits })
      .min(6, { error: ATHLETE_MESSAGES.docNumberTooShort })
      .max(15, { error: ATHLETE_MESSAGES.docNumberTooLong }),
    isAdult: z.boolean().optional().default(false),
    disciplineId: z.string().trim().optional().default(""),
    modality: z.string().trim().optional().default(""),
    level: z.string().trim().optional().default(""),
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
  const errors: AthleteFieldErrors = {};
  for (const issue of error.issues) {
    const field = issue.path[0] as AthleteField | undefined;
    if (field && !errors[field]) errors[field] = issue.message;
  }
  return errors;
}
