import { z } from "zod";

import { firstErrors } from "@/lib/accounts/identity-schema";
import { formatMoment } from "@/lib/athletes/acceptances";

/*
 * Permission to publish the photos and videos of an athlete (ADR-0040), shared by the form, the
 * screens and the server. It is a yes or a no, apart from the terms; no answer is a no.
 */

/**
 * What counts today. "withdrawn" is a no after a yes: there may be something to take down. "none":
 * she never answered, the text changed, or somebody else has to give the yes now.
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

/** One answer of the history. */
export type ImageEntry = {
  id: number;
  authorized: boolean;
  /** ISO time of the server. */
  answeredAt: string;
  version: number;
  /** Who authorized for a minor. */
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

/** "Marta Gómez (Madre) autorizó el 3 de enero de 2027, 10:32 a. m." A no does not say who gave it. */
export function entryText({ authorized, answeredAt, guardian }: ImageEntry): string {
  const when = formatMoment(answeredAt);
  if (!authorized) return `Respondieron que no el ${when}`;
  return `${guardian ? guardianText(guardian) : "La deportista"} autorizó el ${when}`;
}

/** Why she is asked again, when she had answered. */
export function askAgainReason({ answer, document, history, answeredBy }: ImageUse): string | null {
  const [last] = history;
  if (answer !== "none" || !last || !document) return null;
  if (last.version !== document.version) return "El texto cambió desde la última respuesta.";
  if (answeredBy === "academy") return null;
  return answeredBy === "guardian"
    ? "Ahora está registrada como menor de edad, así que responde su acudiente."
    : "Ahora estás registrada como mayor de edad, así que respondes tú.";
}

// ---------------------------------------------------------------------------
// The form
// ---------------------------------------------------------------------------

export type ImageAnswerValues = {
  /** The text on screen: the database refuses the answer to any other. */
  documentId: string;
  answer: "" | "yes" | "no";
  declarationAccepted: boolean;
  opinionHeard: boolean;
};

export type ImageField = Exclude<keyof ImageAnswerValues, "documentId">;

export const IMAGE_MESSAGES = {
  answerRequired: "Elige una respuesta.",
  declarationRequired: "Confirma que eres su representante legal.",
  opinionRequired: "Confirma que escuchaste su opinión.",
} as const;

export const emptyAnswer = (documentId: string): ImageAnswerValues => ({
  documentId,
  answer: "",
  declarationAccepted: false,
  opinionHeard: false,
});

const answerSchema = z.object({
  documentId: z.uuid(),
  answer: z.enum(["yes", "no"], { error: IMAGE_MESSAGES.answerRequired }),
  declarationAccepted: z.boolean(),
  opinionHeard: z.boolean(),
});

/** The yes of a guardian needs the declaration and her opinion; a no never needs anything. */
const guardianAnswerSchema = answerSchema.superRefine((value, ctx) => {
  if (value.answer !== "yes") return;
  const missing = (path: ImageField, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
  if (!value.declarationAccepted) missing("declarationAccepted", IMAGE_MESSAGES.declarationRequired);
  if (!value.opinionHeard) missing("opinionHeard", IMAGE_MESSAGES.opinionRequired);
});

export type ParsedImageAnswer = z.output<typeof answerSchema>;

export function parseImageAnswer(
  values: unknown,
  answeredBy: AnsweredBy,
): { success: true; data: ParsedImageAnswer } | { success: false; fieldErrors: Partial<Record<ImageField, string>> } {
  const parsed = (answeredBy === "guardian" ? guardianAnswerSchema : answerSchema).safeParse(values);
  return parsed.success
    ? { success: true, data: parsed.data }
    : { success: false, fieldErrors: firstErrors<ImageField>(parsed.error) };
}
