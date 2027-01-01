import { z } from "zod";

import { ADULT_DOC_TYPES, type AdultDocType } from "@/lib/accounts/doc-types";
import {
  IDENTITY_MESSAGES,
  docTypeField,
  firstErrors,
  optionalName,
  requiredName,
} from "@/lib/accounts/identity-schema";
import {
  type AddressValues,
  EMPTY_ADDRESS,
  addressProblems,
  addressShape,
  toAddress,
} from "@/lib/address/address";
import type { HealthData } from "@/lib/health/health-data";
import {
  type InjuryField,
  type InjuryValues,
  MAX_INJURIES,
  byMostRecent,
  injuryProblems,
  toInjury,
} from "@/lib/health/injuries";
import type { PersonName } from "@/lib/people/full-name";
import type { Json } from "@/lib/supabase/database.types";

/*
 * First-login onboarding forms (S9; ADR-0021, ADR-0022, ADR-0036). Shared by the
 * client (inline validation) and the server actions (source of truth).
 *
 * Consent: two separate acceptances (terms, data policy); for minors the guardian's
 * name, document, relationship and the legal-representative declaration.
 * Personal data steps: identity (date of birth), contact (phone optional; address by
 * parts, neighborhood and city required; no email), guardian (minors), emergency, health
 * (optional, sensitive; the switches of injuries and conditions ask for the details) and a summary.
 */

/** Guardian relationship options. "Madre" is the designed example. */
export const RELATIONSHIPS = ["Madre", "Padre", "Otro"] as const;

export const BLOOD_TYPES = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"] as const;

export const MESSAGES = {
  termsRequired: "Acepta los términos y condiciones para continuar.",
  dataPolicyRequired: "Acepta la política de tratamiento de datos para continuar.",
  guardianRequired: "Elige quién acepta los términos.",
  keepGuardianRequired: "Elige quién queda como segundo acudiente.",
  declarationRequired: "Confirma que actúas como representante legal de la deportista.",
  firstNameRequired: IDENTITY_MESSAGES.firstNameRequired,
  firstSurnameRequired: IDENTITY_MESSAGES.firstSurnameRequired,
  docTypeRequired: IDENTITY_MESSAGES.docTypeRequired,
  docNumberRequired: "Escribe el número de documento.",
  docNumberDigits: "Escribe solo números, sin puntos ni espacios.",
  docNumberTooShort: "Revisa el número: tiene menos dígitos de los requeridos.",
  docNumberTooLong: "Revisa el número: tiene más dígitos de los permitidos.",
  relationshipRequired: "Elige el parentesco.",
  birthDateRequired: "Escribe la fecha de nacimiento.",
  birthDateInvalid: "Revisa la fecha de nacimiento.",
  phoneInvalid: "Escribe un celular de 10 dígitos.",
  neighborhoodRequired: "Escribe el barrio.",
  cityRequired: "Escribe la ciudad.",
  guardianPhoneRequired: "Escribe el celular del acudiente.",
  secondGuardianPhoneRequired: "Escribe el celular del segundo acudiente.",
  emergencyPhoneRequired: "Escribe el celular de emergencia.",
  bloodTypeInvalid: "Elige una opción de la lista.",
  injuriesRequired: "Agrega la lesión, o elige «No».",
  medicalConditionsRequired: "Escribe cuál es la condición.",
  tooLong: (max: number) => `Escribe máximo ${max} caracteres.`,
} as const;

export type FieldErrors<K extends string> = Partial<Record<K, string>>;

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
export function phone(requiredMessage: string | null) {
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

/** Form fields that hold each part of a person's name. */
type NameKeys<K extends string = string> = Record<keyof PersonName, K>;

/** The validated name of a person asked for with those fields. */
function nameOf<K extends string>(
  keys: NameKeys<K>,
  data: Record<K, string | null>,
): PersonName {
  return {
    firstName: data[keys.firstName] ?? "",
    secondName: data[keys.secondName],
    firstSurname: data[keys.firstSurname] ?? "",
    secondSurname: data[keys.secondSurname],
  };
}

const firstName = requiredName(MESSAGES.firstNameRequired);
const firstSurname = requiredName(MESSAGES.firstSurnameRequired);

// ---------------------------------------------------------------------------
// Consent (ADR-0021)
// ---------------------------------------------------------------------------

/** Who accepts, when it is none of the registered guardians. */
export const OTHER_GUARDIAN = "other";

export type ConsentValues = {
  termsAccepted: boolean;
  dataPolicyAccepted: boolean;
  /** The registered guardian who accepts, or OTHER_GUARDIAN; empty until she says who she is. */
  guardianId: string;
  /** Who stays as the second guardian, when two are registered and somebody else accepts. */
  keepGuardianId: string;
  guardianFirstName: string;
  guardianSecondName: string;
  guardianFirstSurname: string;
  guardianSecondSurname: string;
  guardianDocType: string;
  guardianDocNumber: string;
  guardianRelationship: string;
  declarationAccepted: boolean;
};

export type ConsentField = keyof ConsentValues;

export const CONSENT_NAME = {
  firstName: "guardianFirstName",
  secondName: "guardianSecondName",
  firstSurname: "guardianFirstSurname",
  secondSurname: "guardianSecondSurname",
} as const satisfies NameKeys;

export type ParsedConsent = {
  guardian: {
    /** Null when she is not one of the registered guardians. */
    id: string | null;
    keepId: string | null;
    name: PersonName;
    docType: AdultDocType;
    docNumber: string;
    relationship: string;
  } | null;
};

const consentSeen = z.object({
  isMinor: z.boolean(),
  documents: z.array(z.uuid()),
  guardians: z.array(z.object({ id: z.uuid(), updated_at: z.string() })),
});

/** What the terms sheet showed, to accept only if it is still so. */
export type ConsentSeen = z.output<typeof consentSeen>;

export const parseConsentSeen = (value: unknown): ConsentSeen | null => consentSeen.safeParse(value).data ?? null;

const acceptances = z.object({
  termsAccepted: z.literal(true, { error: MESSAGES.termsRequired }),
  dataPolicyAccepted: z.literal(true, { error: MESSAGES.dataPolicyRequired }),
});

const minorConsent = acceptances.extend({
  guardianId: z.string({ error: MESSAGES.guardianRequired }).min(1, { error: MESSAGES.guardianRequired }),
  keepGuardianId: z.string().default(""),
  guardianFirstName: firstName,
  guardianSecondName: optionalName,
  guardianFirstSurname: firstSurname,
  guardianSecondSurname: optionalName,
  guardianDocType: docTypeField(ADULT_DOC_TYPES),
  guardianDocNumber: docNumber,
  guardianRelationship: relationship,
  declarationAccepted: z.literal(true, { error: MESSAGES.declarationRequired }),
});

export function parseConsent(
  values: unknown,
  isMinor: boolean,
  /** Two guardians are registered and somebody else accepts. The database checks it too. */
  { asksWhoStays = false }: { asksWhoStays?: boolean } = {},
): { success: true; data: ParsedConsent } | { success: false; fieldErrors: FieldErrors<ConsentField> } {
  if (!isMinor) {
    const parsed = acceptances.safeParse(values);
    return parsed.success
      ? { success: true, data: { guardian: null } }
      : { success: false, fieldErrors: firstErrors<ConsentField>(parsed.error) };
  }
  const schema = asksWhoStays
    ? minorConsent.extend({ keepGuardianId: z.string().min(1, { error: MESSAGES.keepGuardianRequired }) })
    : minorConsent;
  const parsed = schema.safeParse(values);
  if (!parsed.success) return { success: false, fieldErrors: firstErrors<ConsentField>(parsed.error) };
  return {
    success: true,
    data: {
      guardian: {
        id: parsed.data.guardianId === OTHER_GUARDIAN ? null : parsed.data.guardianId,
        keepId: parsed.data.keepGuardianId || null,
        name: nameOf(CONSENT_NAME, parsed.data),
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
export type HomeValues = { neighborhood: string; city: string } & AddressValues;
export type ContactValues = { phone: string } & HomeValues;
export type GuardianValues = {
  relationship: string;
  firstName: string;
  secondName: string;
  firstSurname: string;
  secondSurname: string;
  phone: string;
  hasSecond: boolean;
  secondRelationship: string;
  secondFirstName: string;
  secondSecondName: string;
  secondFirstSurname: string;
  secondSecondSurname: string;
  secondPhone: string;
};
export type EmergencyValues = {
  emergencyFirstName: string;
  emergencySecondName: string;
  emergencyFirstSurname: string;
  emergencySecondSurname: string;
  emergencyPhone: string;
};
export type HealthValues = {
  eps: string;
  bloodType: string;
  allergies: string;
  medications: string;
  hasInjuries: boolean;
  /** Stays written while the switch is off, and counts only when it is on. */
  injuries: InjuryValues[];
  hasConditions: boolean;
  medicalConditions: string;
  /** What she wrote when both were one open text (L104). */
  earlierText: string;
};

export type StepValues = {
  identidad: IdentityValues;
  contacto: ContactValues;
  acudiente: GuardianValues;
  emergencia: EmergencyValues;
  salud: HealthValues;
};

export type DataStep = keyof StepValues;

/** Sections that an admin also corrects (ADR-0036); identity and health are only hers. */
export const CONTACT_SECTIONS = ["contacto", "acudiente", "emergencia"] as const satisfies readonly DataStep[];
export type ContactSection = (typeof CONTACT_SECTIONS)[number];

export const GUARDIAN_NAME = {
  firstName: "firstName",
  secondName: "secondName",
  firstSurname: "firstSurname",
  secondSurname: "secondSurname",
} as const satisfies NameKeys;

export const SECOND_GUARDIAN_NAME = {
  firstName: "secondFirstName",
  secondName: "secondSecondName",
  firstSurname: "secondFirstSurname",
  secondSurname: "secondSecondSurname",
} as const satisfies NameKeys;

export const EMERGENCY_NAME = {
  firstName: "emergencyFirstName",
  secondName: "emergencySecondName",
  firstSurname: "emergencyFirstSurname",
  secondSurname: "emergencySecondSurname",
} as const satisfies NameKeys;

export const EMPTY_STEP_VALUES: StepValues = {
  identidad: { secondName: "", secondSurname: "", birthDate: "" },
  contacto: { phone: "", ...EMPTY_ADDRESS, neighborhood: "", city: "" },
  acudiente: {
    relationship: "",
    firstName: "",
    secondName: "",
    firstSurname: "",
    secondSurname: "",
    phone: "",
    hasSecond: false,
    secondRelationship: "",
    secondFirstName: "",
    secondSecondName: "",
    secondFirstSurname: "",
    secondSecondSurname: "",
    secondPhone: "",
  },
  emergencia: {
    emergencyFirstName: "",
    emergencySecondName: "",
    emergencyFirstSurname: "",
    emergencySecondSurname: "",
    emergencyPhone: "",
  },
  salud: {
    eps: "",
    bloodType: "",
    allergies: "",
    medications: "",
    hasInjuries: false,
    injuries: [],
    hasConditions: false,
    medicalConditions: "",
    earlierText: "",
  },
};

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

const contactSchema = z
  .object({
    phone: phone(null),
    ...addressShape,
    neighborhood: requiredText(MESSAGES.neighborhoodRequired),
    city: requiredText(MESSAGES.cityRequired),
  })
  // `when`: the rules of the address show together with the errors of the other fields.
  .superRefine(
    (value, ctx) => {
      for (const [field, message] of Object.entries(addressProblems(value))) {
        ctx.addIssue({ code: "custom", path: [field], message });
      }
    },
    { when: ({ value }) => typeof value === "object" && value !== null },
  )
  .transform(({ phone, neighborhood, city, ...address }) => ({
    phone,
    neighborhood,
    city,
    address: toAddress(address),
  }));

const guardianShape = {
  relationship,
  firstName,
  secondName: optionalName,
  firstSurname,
  secondSurname: optionalName,
  phone: phone(MESSAGES.guardianPhoneRequired),
};

const secondGuardianShape = {
  secondRelationship: relationship,
  secondFirstName: firstName,
  secondSecondName: optionalName,
  secondFirstSurname: firstSurname,
  secondSecondSurname: optionalName,
  secondPhone: phone(MESSAGES.secondGuardianPhoneRequired),
};

/** The guardian and, when the form has one, the second guardian with the same rules. */
const guardianSchema = z.discriminatedUnion("hasSecond", [
  z.object({ hasSecond: z.literal(false), ...guardianShape }).transform((value) => ({
    primary: guardianOf(GUARDIAN_NAME, value, value.relationship, value.phone),
    second: null,
  })),
  z
    .object({ hasSecond: z.literal(true), ...guardianShape, ...secondGuardianShape })
    .transform((value) => ({
      primary: guardianOf(GUARDIAN_NAME, value, value.relationship, value.phone),
      second: guardianOf(SECOND_GUARDIAN_NAME, value, value.secondRelationship, value.secondPhone),
    })),
]);

/**
 * "Acudiente" of "Mi cuenta", and of the admin who corrects it: the main guardian accepted the terms
 * (ADR-0021), so of her only the phone changes; the second one is added, changed and removed (ADR-0022).
 */
const guardianContactSchema = z.discriminatedUnion("hasSecond", [
  z
    .object({ hasSecond: z.literal(false), phone: guardianShape.phone })
    .transform((value) => ({ phone: value.phone ?? "", second: null })),
  z
    .object({ hasSecond: z.literal(true), phone: guardianShape.phone, ...secondGuardianShape })
    .transform((value) => ({
      phone: value.phone ?? "",
      second: guardianOf(SECOND_GUARDIAN_NAME, value, value.secondRelationship, value.secondPhone),
    })),
]);

export type ParsedGuardianContact = z.output<typeof guardianContactSchema>;

function guardianOf<K extends string>(
  keys: NameKeys<K>,
  value: Record<K, string | null>,
  relationship: string,
  phone: string | null,
) {
  return { name: nameOf(keys, value), relationship, phone: phone ?? "" };
}

const emergencySchema = z
  .object({
    emergencyFirstName: firstName,
    emergencySecondName: optionalName,
    emergencyFirstSurname: firstSurname,
    emergencySecondSurname: optionalName,
    emergencyPhone: phone(MESSAGES.emergencyPhoneRequired),
  })
  .transform((value) => ({ name: nameOf(EMERGENCY_NAME, value), phone: value.emergencyPhone ?? "" }));

type HealthLimits = { today: string; birthDate: string | null };

const healthSchema = (limits: HealthLimits) =>
  z
    .object({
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
      medications: optionalText(),
      hasInjuries: z.boolean().default(false),
      injuries: z
        .array(z.object({ name: z.string(), month: z.string(), year: z.string(), day: z.string() }))
        .max(MAX_INJURIES)
        .default([]),
      hasConditions: z.boolean().default(false),
      medicalConditions: optionalText(),
      earlierText: optionalText(),
    })
    // `when`: the details of what is on show together with the errors of the other fields.
    .superRefine(
      (value, ctx) => {
        const issue = (path: PropertyKey[], message: string) => ctx.addIssue({ code: "custom", path, message });
        if (value.hasInjuries) {
          if (!value.injuries.length) issue(["hasInjuries"], MESSAGES.injuriesRequired);
          value.injuries.forEach((injury, index) => {
            for (const [field, message] of Object.entries(injuryProblems(injury, limits))) {
              issue(["injuries", index, field], message);
            }
          });
        }
        if (value.hasConditions && !value.medicalConditions?.trim()) {
          issue(["medicalConditions"], MESSAGES.medicalConditionsRequired);
        }
      },
      { when: ({ value }) => typeof value === "object" && value !== null && Array.isArray((value as HealthValues).injuries) },
    )
    .transform(
      ({ hasInjuries, injuries, hasConditions, medicalConditions, ...health }): HealthData => ({
        ...health,
        injuries: hasInjuries ? byMostRecent(injuries.map(toInjury)) : [],
        medicalConditions: hasConditions ? medicalConditions : null,
      }),
    );

export type ParsedStep = {
  identidad: z.output<ReturnType<typeof identitySchema>>;
  contacto: z.output<typeof contactSchema>;
  acudiente: z.output<typeof guardianSchema>;
  emergencia: z.output<typeof emergencySchema>;
  salud: HealthData;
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

type Parsed<T, K extends string> = { success: true; data: T } | { success: false; fieldErrors: FieldErrors<K> };

export function parseGuardianContact(values: unknown): Parsed<ParsedGuardianContact, keyof GuardianValues> {
  const parsed = guardianContactSchema.safeParse(values);
  return parsed.success
    ? { success: true, data: parsed.data }
    : { success: false, fieldErrors: firstErrors(parsed.error) };
}

/** Where an error shows: a field, or one of an injury of the list ("injuries.0.name"). */
type StepField<S extends DataStep> =
  | (keyof StepValues[S] & string)
  | (S extends "salud" ? `injuries.${number}.${InjuryField}` : never);

/** The first error of each field, by its whole path. */
function errorsByPath<Field extends string>(error: z.ZodError): FieldErrors<Field> {
  const errors: FieldErrors<Field> = {};
  for (const { path, message } of error.issues) errors[path.join(".") as Field] ??= message;
  return errors;
}

/** `birthDate`: the saved one, for the dates of the other sections that cannot be earlier. */
export function parseStep<S extends DataStep>(
  step: S,
  values: unknown,
  today = bogotaToday(),
  birthDate: string | null = null,
): Parsed<ParsedStep[S], StepField<S>> {
  const schema = {
    identidad: identitySchema(today),
    contacto: contactSchema,
    acudiente: guardianSchema,
    emergencia: emergencySchema,
    salud: healthSchema({ today, birthDate }),
  }[step];
  const parsed = schema.safeParse(values);
  return parsed.success
    ? { success: true, data: parsed.data as ParsedStep[S] }
    : { success: false, fieldErrors: errorsByPath(parsed.error) };
}

export function isContactSection(value: unknown): value is ContactSection {
  return (CONTACT_SECTIONS as readonly unknown[]).includes(value);
}

export function isDataStep(value: unknown): value is DataStep {
  return value === "identidad" || value === "contacto" || value === "acudiente" || value === "emergencia" || value === "salud";
}

// ---------------------------------------------------------------------------
// Results of the server actions
// ---------------------------------------------------------------------------

export type ConsentResult =
  | { status: "invalid"; fieldErrors: FieldErrors<ConsentField> }
  /** The academy changed something while the sheet was open: nothing was accepted. */
  | { status: "changed" }
  | { status: "error" };

export type StepResult =
  /** With the step as it is saved now, to compare it the next time. */
  | { status: "saved"; seen: Json }
  | { status: "invalid"; fieldErrors: Record<string, string | undefined> }
  /** It was saved from another screen since this one opened: nothing was written. */
  | { status: "changed" }
  | { status: "error" };

export type CompleteResult = { status: "incomplete" } | { status: "error" };
