import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

import {
  type AnsweredBy,
  type ImageAnswer,
  type ImageStatus,
  type ImageUse,
  answerOf,
} from "./answer";

/*
 * The permission of photos and videos (ADR-0040), read with the client of whoever is
 * signed in: an athlete reads her own, an admin reads all of them. The answers are written in save.ts.
 * Data of minors: errors carry only the table and the code.
 */

type Client = SupabaseClient<Database>;

export async function loadStates(client: Client, athleteId?: string) {
  const { data, error } = await client.rpc("image_use_state", athleteId ? { p_athlete_id: athleteId } : {});
  if (error) throw new Error(`image_use_state: ${error.code}`);
  return data;
}

/** What counts today, by athlete. Of all of them for an admin. */
export async function loadImageAnswers(client: Client): Promise<Map<string, ImageAnswer>> {
  return new Map((await loadStates(client)).map((row) => [row.athlete_id, answerOf(row)]));
}

type StateRow = Awaited<ReturnType<typeof loadStates>>[number];

const statusOf = (row: StateRow): ImageStatus => ({
  answer: answerOf(row),
  answeredBy: row.answered_by as AnsweredBy,
});

/** Null while no text is published: then nothing is asked and nothing is pending. */
export async function loadImageStatus(client: Client, athleteId: string): Promise<ImageStatus | null> {
  const [state] = await loadStates(client, athleteId);
  return state ? statusOf(state) : null;
}

export type ImageProgress = { people: number; authorized: number; pending: number };

/** How the active athletes are doing, for the list of what the academy asks; null without a text. */
export async function loadImageProgress(client: Client): Promise<ImageProgress | null> {
  const [states, active] = await Promise.all([
    loadStates(client),
    client.from("profiles").select("id").eq("role", "athlete").eq("status", "active"),
  ]);
  if (active.error) throw new Error(`profiles: ${active.error.code}`);
  if (!states.length) return null;
  const ids = new Set(active.data.map(({ id }) => id));
  const statuses = states.filter((row) => ids.has(row.athlete_id)).map(statusOf);
  return {
    people: statuses.length,
    authorized: statuses.filter(({ answer }) => answer === "yes").length,
    pending: statuses.filter(({ answer }) => answer === "none").length,
  };
}

export async function loadImageUse(client: Client, athleteId: string): Promise<ImageUse> {
  const [state] = await loadStates(client, athleteId);
  const [document, consent, history] = await Promise.all([
    state ? client.from("legal_documents").select("id, version, title, body").eq("id", state.document_id).single() : null,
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
      .select("id, authorized, answered_at, guardian_consent_id, signer_name, signer_relationship, legal_documents(kind, version)")
      .eq("profile_id", athleteId)
      .order("id", { ascending: false }),
  ]);
  if (document?.error) throw new Error(`legal_documents: ${document.error.code}`);
  if (consent.error) throw new Error(`consents: ${consent.error.code}`);
  if (history.error) throw new Error(`image_authorizations: ${history.error.code}`);

  return {
    answer: state ? answerOf(state) : "none",
    document: document?.data ?? null,
    history: history.data.map((row) => ({
      id: row.id,
      authorized: row.authorized,
      answeredAt: row.answered_at,
      version: row.legal_documents.version,
      isForMinor: row.legal_documents.kind === "image_use_minor",
      guardian:
        row.guardian_consent_id !== null && row.signer_name
          ? { name: row.signer_name, relationship: row.signer_relationship }
          : null,
    })),
    answeredBy: (state?.answered_by ?? "athlete") as AnsweredBy,
    guardian: consent.data?.guardian_full_name
      ? { name: consent.data.guardian_full_name, relationship: consent.data.guardian_relationship }
      : null,
  };
}
