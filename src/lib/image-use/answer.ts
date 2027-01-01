import { z } from "zod";

import { firstErrors } from "@/lib/accounts/identity-schema";
import { formatMoment } from "@/lib/athletes/acceptances";

/*
 * Permission to publish the photos and videos of an athlete (ADR-0040), shared by the form, the
 * screens and the server. It is a yes or a no, apart from the terms; no answer is a no.
 */

/**
 * What counts today. "withdrawn" is a no after a yes: there may be something to take down. "none":
 * she never answered, the text or the main guardian changed, or somebody else has to give the yes now.
 */
export type ImageAnswer = "yes" | "no" | "withdrawn" | "none";

export const ANSWER_LABEL: Record<ImageAnswer, string> = {
  yes: "Con permiso",
  no: "Sin permiso",
  withdrawn: "Permiso retirado",
  none: "Sin respuesta",
};

/** From a row of image_use_state(). */
export function answerOf(row: { authorized: boolean | null; withdrawn: boolean }): ImageAnswer {
  if (row.authorized === null) return "none";
  if (row.authorized) return "yes";
  return row.withdrawn ? "withdrawn" : "no";
}

/**
 * Who gives the yes. "academy": her birth date contradicts her mark of minor, so the admin corrects
 * it first.
 */
export type AnsweredBy = "guardian" | "athlete" | "academy";

export type ImageDocument = { id: string; version: number; title: string; body: string };

export type ImageGuardian = { name: string; relationship: string | null };

/** What counts today, and who has to give the yes. */
export type ImageStatus = { answer: ImageAnswer; answeredBy: AnsweredBy };

/** It waits in "Documentos" until somebody signs or says no. The admin has to act first on "academy". */
export const isPendingAnswer = ({ answer, answeredBy }: ImageStatus) => answer === "none" && answeredBy !== "academy";

/** The same for the progress of her documents: null when nothing is asked of her. */
export const permissionPending = (status: ImageStatus | null): boolean | null =>
  status && status.answeredBy !== "academy" ? isPendingAnswer(status) : null;

/** One answer of the history. */
export type ImageEntry = {
  id: number;
  authorized: boolean;
  /** ISO time of the server. */
  answeredAt: string;
  version: number;
  /** The text for the guardian of a minor, or the one for an adult. */
  isForMinor: boolean;
  /** Who signed for a minor. */
  guardian: ImageGuardian | null;
};

export type ImageUse = {
  answer: ImageAnswer;
  /** Null when no text is published: then nothing is asked. */
  document: ImageDocument | null;
  /** The newest first. */
  history: ImageEntry[];
  answeredBy: AnsweredBy;
  /** The guardian who accepted the terms: the only one who can authorize for a minor. */
  guardian: ImageGuardian | null;
};

export const guardianText = ({ name, relationship }: ImageGuardian) =>
  relationship ? `${name} (${relationship})` : name;

/** "Marta Gómez (Madre) firmó el permiso el 3 de enero de 2027, 10:32 a. m." A no does not say who gave it. */
export function entryText({ authorized, answeredAt, guardian }: ImageEntry): string {
  const when = formatMoment(answeredAt);
  if (!authorized) return `Respondieron que no el ${when}`;
  return `${guardian ? guardianText(guardian) : "La deportista"} firmó el permiso el ${when}`;
}

export const GUARDIAN_CHANGED = "Cambió el acudiente principal, así que ahora responde el nuevo acudiente.";

/** What the guardian of before answered does not count: the text is the same, and nobody else answers now. */
export const isOfFormerGuardian = ({ answer, document, history: [last], answeredBy }: ImageUse) =>
  answer === "none" && answeredBy === "guardian" && Boolean(last?.isForMinor) && last.version === document?.version;

/** Why she is asked again, when she had answered. */
export function askAgainReason(use: ImageUse): string | null {
  const { answer, document, history, answeredBy } = use;
  const [last] = history;
  if (answer !== "none" || !last || !document) return null;
  if (answeredBy === "academy") return null;
  if (isOfFormerGuardian(use)) return GUARDIAN_CHANGED;
  if (last.isForMinor === (answeredBy === "guardian")) return "El texto cambió desde la última respuesta.";
  return answeredBy === "guardian"
    ? "Ahora está registrada como menor de edad, así que responde su acudiente."
    : "Ahora estás registrada como mayor de edad, así que respondes tú.";
}

// ---------------------------------------------------------------------------
// The form
// ---------------------------------------------------------------------------

export const SIGNATURE_METHODS = ["drawn", "uploaded"] as const;
export type SignatureMethod = (typeof SIGNATURE_METHODS)[number];

export type SignatureValue = {
  method: SignatureMethod;
  /** Data URL of the image, on white. Empty while what was drawn is too short to be a signature. */
  image: string;
};

export type ImageAnswerValues = {
  /** The text on screen: the database refuses the answer to any other. */
  documentId: string;
  answer: "" | "yes" | "no";
  declarationAccepted: boolean;
  opinionHeard: boolean;
  /** Of whoever gives the yes. A no is not signed. */
  signature: SignatureValue | null;
};

export type ImageField = Exclude<keyof ImageAnswerValues, "documentId">;

export const IMAGE_MESSAGES = {
  answerRequired: "Elige una respuesta.",
  declarationRequired: "Confirma que eres su representante legal.",
  opinionRequired: "Confirma que escuchaste su opinión.",
  signatureRequired: "Falta la firma.",
  signatureShort: "La firma quedó muy corta. Bórrala y firma de nuevo.",
  signatureUnreadable: "No pudimos leer la firma. Firma de nuevo o carga otra imagen.",
} as const;

export const emptyAnswer = (documentId: string): ImageAnswerValues => ({
  documentId,
  answer: "",
  declarationAccepted: false,
  opinionHeard: false,
  signature: null,
});

/** Longer than any image the form makes, and under what an action of the server takes. */
const SIGNATURE_MAX_LENGTH = 700_000;

const answerSchema = z.object({
  documentId: z.uuid(),
  answer: z.enum(["yes", "no"], { error: IMAGE_MESSAGES.answerRequired }),
  declarationAccepted: z.boolean(),
  opinionHeard: z.boolean(),
  signature: z
    .object({ method: z.enum(SIGNATURE_METHODS), image: z.string().max(SIGNATURE_MAX_LENGTH) })
    .nullable(),
});

/** What a yes needs. A no never needs anything. */
const answerSchemaFor = (answeredBy: AnsweredBy) =>
  answerSchema.superRefine((value, ctx) => {
    if (value.answer !== "yes") return;
    const missing = (path: ImageField, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (answeredBy === "guardian") {
      if (!value.declarationAccepted) missing("declarationAccepted", IMAGE_MESSAGES.declarationRequired);
      if (!value.opinionHeard) missing("opinionHeard", IMAGE_MESSAGES.opinionRequired);
    }
    if (!value.signature) missing("signature", IMAGE_MESSAGES.signatureRequired);
    else if (!value.signature.image) missing("signature", IMAGE_MESSAGES.signatureShort);
  });

export type ParsedImageAnswer = z.output<typeof answerSchema>;

export function parseImageAnswer(
  values: unknown,
  answeredBy: AnsweredBy,
): { success: true; data: ParsedImageAnswer } | { success: false; fieldErrors: Partial<Record<ImageField, string>> } {
  const parsed = answerSchemaFor(answeredBy).safeParse(values);
  return parsed.success
    ? { success: true, data: parsed.data }
    : { success: false, fieldErrors: firstErrors<ImageField>(parsed.error) };
}
