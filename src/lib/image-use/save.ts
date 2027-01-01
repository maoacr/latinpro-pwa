import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { AccountClients } from "@/lib/accounts/provision-account";
import type { Database } from "@/lib/supabase/database.types";

import { type AnsweredBy, IMAGE_MESSAGES, type ImageField, parseImageAnswer } from "./answer";
import { cleanSignature } from "./clean-signature";
import { loadStates } from "./data";
import { discardSignature, uploadSignature } from "./signature-store";

/*
 * Writes of the permission of photos and videos (ADR-0040), with the session of the athlete: nobody
 * answers for her. Only the file of the signature goes with the service role (ADR-0014). Errors
 * carry only the table and the code.
 */

export type SaveImageResult =
  | { status: "saved" }
  | { status: "invalid"; fieldErrors: Partial<Record<ImageField, string>> };

type Client = SupabaseClient<Database>;

type ImageAnswerInput = { userId: string; ip: string | null; userAgent: string | null; values: unknown };

/** Adds one answer. The database writes when, and which guardian signs. */
export async function saveImageAnswer(
  { session, admin }: AccountClients,
  input: ImageAnswerInput,
): Promise<SaveImageResult> {
  const [state] = await loadStates(session, input.userId);
  if (!state) throw new Error("image_use_state: nothing to answer");
  const parsed = parseImageAnswer(input.values, state.answered_by as AnsweredBy);
  if (!parsed.success) return { status: "invalid", fieldErrors: parsed.fieldErrors };

  const { documentId, answer, declarationAccepted, opinionHeard, signature } = parsed.data;
  const row = {
    profile_id: input.userId,
    legal_document_id: documentId,
    authorized: answer === "yes",
    declaration_accepted: declarationAccepted,
    opinion_heard: opinionHeard,
    ip: input.ip,
    user_agent: input.userAgent?.slice(0, 512) ?? null,
  };
  if (answer === "no" || !signature) {
    const { error } = await session.from("image_authorizations").insert(row);
    if (error) throw new Error(`image_authorizations: ${error.code}`);
    return { status: "saved" };
  }

  const clean = await cleanSignature(signature.image);
  if (!clean) return { status: "invalid", fieldErrors: { signature: IMAGE_MESSAGES.signatureUnreadable } };
  const path = await uploadSignature(admin, input.userId, clean);
  const { error } = await session
    .from("image_authorizations")
    .insert({ ...row, signature_path: path, signature_method: signature.method });
  if (!error) return { status: "saved" };
  await discardSignature(admin, path);
  throw new Error(`image_authorizations: ${error.code}`);
}

/** Leaves the question for later: it is not asked again, and waits in "Documentos". */
export async function postponeImageQuestion(session: Client): Promise<void> {
  const { error } = await session.rpc("postpone_image_question");
  if (error) throw new Error(`postpone_image_question: ${error.code}`);
}
