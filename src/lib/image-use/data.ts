import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { currentDocuments } from "@/lib/onboarding/consent";
import type { Database } from "@/lib/supabase/database.types";

import {
  type AnsweredBy,
  type ImageAnswer,
  type ImageField,
  type ImageUse,
  answerOf,
  parseImageAnswer,
} from "./answer";

/*
 * The permission of photos and videos (ADR-0040), read and written with the client of whoever is
 * signed in: an athlete reads and answers her own, an admin reads all of them and answers none.
 * Data of minors: errors carry only the table and the code.
 */

type Client = SupabaseClient<Database>;

async function loadStates(client: Client, athleteId?: string) {
  const { data, error } = await client.rpc("image_use_state", athleteId ? { p_athlete_id: athleteId } : {});
  if (error) throw new Error(`image_use_state: ${error.code}`);
  return data;
}

/** What counts today, by athlete. Of all of them for an admin. */
export async function loadImageAnswers(client: Client): Promise<Map<string, ImageAnswer>> {
  return new Map((await loadStates(client)).map((row) => [row.athlete_id, answerOf(row)]));
}

export async function loadImageAnswer(client: Client, athleteId: string): Promise<ImageAnswer> {
  const [state] = await loadStates(client, athleteId);
  return state ? answerOf(state) : "none";
}

export async function loadImageUse(client: Client, athleteId: string): Promise<ImageUse> {
  const [[state], [document], consent, history] = await Promise.all([
    loadStates(client, athleteId),
    currentDocuments(client, ["image_use"]),
    client
      .from("consents")
      .select("guardian_full_name, guardian_relationship")
      .eq("profile_id", athleteId)
      .not("guardian_full_name", "is", null)
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle(),
    client
      .from("image_authorizations")
      .select("id, authorized, answered_at, legal_documents(version), consents(guardian_full_name, guardian_relationship)")
      .eq("profile_id", athleteId)
      .order("id", { ascending: false }),
  ]);
  if (consent.error) throw new Error(`consents: ${consent.error.code}`);
  if (history.error) throw new Error(`image_authorizations: ${history.error.code}`);

  const guardianOf = (row: { guardian_full_name: string | null; guardian_relationship: string | null } | null) =>
    row?.guardian_full_name ? { name: row.guardian_full_name, relationship: row.guardian_relationship } : null;
  return {
    answer: state ? answerOf(state) : "none",
    document: document ?? null,
    history: history.data.map((row) => ({
      id: row.id,
      authorized: row.authorized,
      answeredAt: row.answered_at,
      version: row.legal_documents.version,
      guardian: guardianOf(row.consents),
    })),
    answeredBy: (state?.answered_by ?? "athlete") as AnsweredBy,
    guardian: guardianOf(consent.data),
  };
}

export type SaveImageResult =
  | { status: "saved" }
  | { status: "invalid"; fieldErrors: Partial<Record<ImageField, string>> };

/** Adds one answer. The database writes when, and which guardian authorizes. */
export async function saveImageAnswer(
  client: Client,
  input: { userId: string; ip: string | null; userAgent: string | null; values: unknown },
): Promise<SaveImageResult> {
  const [state] = await loadStates(client, input.userId);
  if (!state) throw new Error("image_use_state: nothing to answer");
  const parsed = parseImageAnswer(input.values, state.answered_by as AnsweredBy);
  if (!parsed.success) return { status: "invalid", fieldErrors: parsed.fieldErrors };

  const { documentId, answer, declarationAccepted, opinionHeard } = parsed.data;
  const { error } = await client.from("image_authorizations").insert({
    profile_id: input.userId,
    legal_document_id: documentId,
    authorized: answer === "yes",
    declaration_accepted: declarationAccepted,
    opinion_heard: opinionHeard,
    ip: input.ip,
    user_agent: input.userAgent?.slice(0, 512) ?? null,
  });
  if (error) throw new Error(`image_authorizations: ${error.code}`);
  return { status: "saved" };
}
