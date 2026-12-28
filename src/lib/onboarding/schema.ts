import { z } from "zod";

/*
 * First-login onboarding forms (S9; ADR-0021, ADR-0022, ADR-0036). Shared by the
 * client (inline validation) and the server actions (source of truth).
 *
 * Consent: two separate acceptances (terms, data policy); for minors the guardian's
 * full name, document, relationship and the legal-representative declaration.
 * Personal data steps: identity (date of birth), contact (phone optional; address,
 * neighborhood and city required; no email), guardian (minors), emergency, health
 * (optional, sensitive) and a summary.
 */

export const DOC_TYPES = ["CC", "TI"] as const;
export type DocType = (typeof DOC_TYPES)[number];

export const DOC_TYPE_LABEL: Record<DocType, string> = {
  CC: "CC · Cédula de ciudadanía",
  TI: "TI · Tarjeta de identidad",
};

/** Guardian relationship options. "Madre" is the designed example. */
export const RELATIONSHIPS = ["Madre", "Padre", "Otro"] as const;

export const BLOOD_TYPES = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"] as const;

export const MESSAGES = {
  termsRequired: "Acepta los términos y condiciones para continuar.",
  dataPolicyRequired: "Acepta la política de tratamiento de datos para continuar.",
  declarationRequired: "Confirma que actúas como representante legal de la deportista.",
  guardianNameRequired: "Escribe el nombre completo del acudiente.",
  docTypeRequired: "Elige el tipo de documento.",
  docNumberRequired: "Escribe el número de documento.",
  docNumberDigits: "Escribe solo números, sin puntos ni espacios.",
  docNumberTooShort: "Revisa el número: tiene menos dígitos de los requeridos.",
  docNumberTooLong: "Revisa el número: tiene más dígitos de los permitidos.",
  relationshipRequired: "Elige el parentesco.",
  birthDateRequired: "Escribe la fecha de nacimiento.",
  birthDateInvalid: "Revisa la fecha de nacimiento.",
  phoneInvalid: "Escribe un celular de 10 dígitos.",
  addressRequired: "Escribe la dirección.",
  neighborhoodRequired: "Escribe el barrio.",
  cityRequired: "Escribe la ciudad.",
  guardianPhoneRequired: "Escribe el celular del acudiente.",
  secondGuardianNameRequired: "Escribe el nombre completo del segundo acudiente.",
  secondGuardianPhoneRequired: "Escribe el celular del segundo acudiente.",
  emergencyNameRequired: "Escribe el nombre del contacto de emergencia.",
  emergencyPhoneRequired: "Escribe el celular de emergencia.",
  bloodTypeInvalid: "Elige una opción de la lista.",
  tooLong: (max: number) => `Escribe máximo ${max} caracteres.`,
} as const;

export type FieldErrors<K extends string> = Partial<Record<K, string>>;

function fieldErrorsOf<K extends string>(error: z.ZodError): FieldErrors<K> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "");
    if (key && !errors[key]) errors[key] = issue.message;
  }
  return errors as FieldErrors<K>;
}

function requiredText(message: string, max = 120) {
  return z
    .string({ error: message })
    .trim()
    .min(1, { error: message })
    .max(max, { error: MESSAGES.tooLong(max) });
}

function optionalText(max = 500) {
  return z
    .string()
    .trim()
    .max(max, { error: MESSAGES.tooLong(max) })
    .optional()
    .transform((value) => (value ? value : null));
}

/** Colombian mobile: 10 digits; spaces, dashes and dots are ignored. */
function phone(requiredMessage: string | null) {
  return z
    .string()
    .optional()
    .transform((value) => (value ?? "").replace(/[\s.-]/g, ""))
    .superRefine((value, ctx) => {
      if (!value) {
        if (requiredMessage) ctx.addIssue({ code: "custom", message: requiredMessage });
        return;
      }
      if (!/^\d{10}$/.test(value)) ctx.addIssue({ code: "custom", message: MESSAGES.phoneInvalid });
    })
    .transform((value) => (value ? value : null));
}

const docNumber = z
  .string({ error: MESSAGES.docNumberRequired })
  .trim()
  .min(1, { error: MESSAGES.docNumberRequired })
  .regex(/^\d+$/, { error: MESSAGES.docNumberDigits })
  .min(6, { error: MESSAGES.docNumberTooShort })
  .max(15, { error: MESSAGES.docNumberTooLong });

const relationship = z.enum(RELATIONSHIPS, { error: MESSAGES.relationshipRequired });

// ---------------------------------------------------------------------------
// Consent (ADR-0021)
// ---------------------------------------------------------------------------

export type ConsentValues = {
  termsAccepted: boolean;
  dataPolicyAccepted: boolean;
  guardianFullName: string;
  guardianDocType: string;
  guardianDocNumber: string;
  guardianRelationship: string;
  declarationAccepted: boolean;
};

export type ConsentField = keyof ConsentValues;

export type ParsedConsent = {
  guardian: {
    fullName: string;
    docType: DocType;
    docNumber: string;
    relationship: string;
  } | null;
};

const acceptances = z.object({
  termsAccepted: z.literal(true, { error: MESSAGES.termsRequired }),
  dataPolicyAccepted: z.literal(true, { error: MESSAGES.dataPolicyRequired }),
});

const minorConsent = acceptances.extend({
  guardianFullName: requiredText(MESSAGES.guardianNameRequired),
  guardianDocType: z.enum(DOC_TYPES, { error: MESSAGES.docTypeRequired }),
  guardianDocNumber: docNumber,
  guardianRelationship: relationship,
  declarationAccepted: z.literal(true, { error: MESSAGES.declarationRequired }),
});

export function parseConsent(
  values: unknown,
  isMinor: boolean,
): { success: true; data: ParsedConsent } | { success: false; fieldErrors: FieldErrors<ConsentField> } {
  if (!isMinor) {
    const parsed = acceptances.safeParse(values);
    return parsed.success
      ? { success: true, data: { guardian: null } }
      : { success: false, fieldErrors: fieldErrorsOf<ConsentField>(parsed.error) };
  }
  const parsed = minorConsent.safeParse(values);
  if (!parsed.success) return { success: false, fieldErrors: fieldErrorsOf<ConsentField>(parsed.error) };
  return {
    success: true,
    data: {
      guardian: {
        fullName: parsed.data.guardianFullName,
        docType: parsed.data.guardianDocType,
        docNumber: parsed.data.guardianDocNumber,
        relationship: parsed.data.guardianRelationship,
      },
    },
  };
}

// ---------------------------------------------------------------------------
// Personal data steps (ADR-0022)
// ---------------------------------------------------------------------------

export const STEP_IDS = ["identidad", "contacto", "acudiente", "emergencia", "salud", "resumen"] as const;
export type StepId = (typeof STEP_IDS)[number];

export const STEP_LABEL: Record<StepId, string> = {
  identidad: "Identidad",
  contacto: "Contacto",
  acudiente: "Acudiente",
  emergencia: "Emergencia",
  salud: "Salud",
  resumen: "Resumen",
};

/** Steps of the personal data form: the guardian step only for minors. */
export function stepsFor(isMinor: boolean): StepId[] {
  return STEP_IDS.filter((step) => isMinor || step !== "acudiente");
}

/** yyyy-mm-dd of a calendar date, compared as text (no time zone involved). */
function isValidBirthDate(value: string, today: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return false;
  return value >= "1900-01-01" && value <= today;
}

export type IdentityValues = { secondName: string; secondSurname: string; birthDate: string };
export type ContactValues = { phone: string; address: string; neighborhood: string; city: string };
export type GuardianValues = {
  relationship: string;
  fullName: string;
  phone: string;
  hasSecond: boolean;
  secondRelationship: string;
  secondFullName: string;
  secondPhone: string;
};
export type EmergencyValues = { emergencyName: string; emergencyPhone: string };
export type HealthValues = {
  eps: string;
  bloodType: string;
  allergies: string;
  conditions: string;
  medications: string;
};

export type StepValues = {
  identidad: IdentityValues;
  contacto: ContactValues;
  acudiente: GuardianValues;
  emergencia: EmergencyValues;
  salud: HealthValues;
};

export type DataStep = keyof StepValues;

function identitySchema(today: string) {
  return z.object({
    secondName: optionalText(60),
    secondSurname: optionalText(60),
    birthDate: z
      .string({ error: MESSAGES.birthDateRequired })
      .trim()
      .min(1, { error: MESSAGES.birthDateRequired })
      .refine((value) => isValidBirthDate(value, today), { error: MESSAGES.birthDateInvalid }),
  });
}

const contactSchema = z.object({
  phone: phone(null),
  address: requiredText(MESSAGES.addressRequired),
  neighborhood: requiredText(MESSAGES.neighborhoodRequired),
  city: requiredText(MESSAGES.cityRequired),
});

const guardianSchema = z
  .object({
    relationship,
    fullName: requiredText(MESSAGES.guardianNameRequired),
    phone: phone(MESSAGES.guardianPhoneRequired),
    hasSecond: z.boolean().optional().default(false),
    secondRelationship: z.string().optional().default(""),
    secondFullName: z.string().optional().default(""),
    secondPhone: z.string().optional().default(""),
  })
  .superRefine((value, ctx) => {
    if (!value.hasSecond) return;
    const check = <T>(key: string, schema: z.ZodType<T>, input: unknown) => {
      const result = schema.safeParse(input);
      if (!result.success) {
        ctx.addIssue({ code: "custom", path: [key], message: result.error.issues[0]?.message ?? "" });
      }
    };
    check("secondRelationship", relationship, value.secondRelationship);
    check("secondFullName", requiredText(MESSAGES.secondGuardianNameRequired), value.secondFullName);
    check("secondPhone", phone(MESSAGES.secondGuardianPhoneRequired), value.secondPhone);
  })
  .transform((value) => ({
    primary: { relationship: value.relationship, fullName: value.fullName, phone: value.phone as string },
    second: value.hasSecond
      ? {
          relationship: value.secondRelationship.trim(),
          fullName: value.secondFullName.trim(),
          phone: value.secondPhone.replace(/[\s.-]/g, ""),
        }
      : null,
  }));

const emergencySchema = z.object({
  emergencyName: requiredText(MESSAGES.emergencyNameRequired),
  emergencyPhone: phone(MESSAGES.emergencyPhoneRequired),
});

const healthSchema = z.object({
  eps: optionalText(120),
  bloodType: z
    .string()
    .optional()
    .transform((value) => value ?? "")
    .refine((value) => value === "" || (BLOOD_TYPES as readonly string[]).includes(value), {
      error: MESSAGES.bloodTypeInvalid,
    })
    .transform((value) => (value ? value : null)),
  allergies: optionalText(),
  conditions: optionalText(),
  medications: optionalText(),
});

export type ParsedStep = {
  identidad: z.output<ReturnType<typeof identitySchema>>;
  contacto: z.output<typeof contactSchema>;
  acudiente: z.output<typeof guardianSchema>;
  emergencia: z.output<typeof emergencySchema>;
  salud: z.output<typeof healthSchema>;
};

/** Today as yyyy-mm-dd in America/Bogota (ADR-0011). */
export function bogotaToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function parseStep<S extends DataStep>(
  step: S,
  values: unknown,
  today = bogotaToday(),
):
  | { success: true; data: ParsedStep[S] }
  | { success: false; fieldErrors: FieldErrors<keyof StepValues[S] & string> } {
  const schema = {
    identidad: identitySchema(today),
    contacto: contactSchema,
    acudiente: guardianSchema,
    emergencia: emergencySchema,
    salud: healthSchema,
  }[step];
  const parsed = schema.safeParse(values);
  return parsed.success
    ? { success: true, data: parsed.data as ParsedStep[S] }
    : { success: false, fieldErrors: fieldErrorsOf(parsed.error) };
}

export function isDataStep(value: unknown): value is DataStep {
  return value === "identidad" || value === "contacto" || value === "acudiente" || value === "emergencia" || value === "salud";
}

// ---------------------------------------------------------------------------
// Results of the server actions
// ---------------------------------------------------------------------------

export type ConsentResult =
  | { status: "invalid"; fieldErrors: FieldErrors<ConsentField> }
  | { status: "error" };

export type StepResult =
  | { status: "saved" }
  | { status: "invalid"; fieldErrors: Record<string, string> }
  | { status: "error" };

export type CompleteResult = { status: "incomplete" } | { status: "error" };
