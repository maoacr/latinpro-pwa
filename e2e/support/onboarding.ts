import type { SupabaseClient } from "@supabase/supabase-js";

import { type Role, type TestAccount, createAccount } from "./local-supabase";

/*
 * Helpers of the first-login onboarding E2E suite (S9) on the LOCAL Supabase stack
 * (see local-supabase.ts). Accounts start without consents or personal data.
 */

/** Account on its first login: no consents and no personal data; minor when asked. */
export async function createFirstLoginAccount(
  client: SupabaseClient,
  spec: { username: string; role: Role; minor?: boolean },
): Promise<TestAccount> {
  const account = await createAccount(client, { username: spec.username, role: spec.role, onboarded: false });
  if (spec.minor) {
    const { error } = await client.from("profiles").update({ is_minor: true }).eq("id", account.id);
    if (error) throw new Error(`profiles ${spec.username}: ${error.message}`);
  }
  return account;
}

type ConsentRow = {
  profile_id: string;
  legal_document_id: string;
  accepted_at: string;
  ip: string | null;
  user_agent: string | null;
  guardian_full_name: string | null;
  guardian_doc_type: string | null;
  guardian_doc_number: string | null;
  guardian_relationship: string | null;
  declaration_accepted: boolean;
};

export async function consentsOf(client: SupabaseClient, profileId: string) {
  const { data, error } = await client
    .from("consents")
    .select(
      "profile_id, legal_document_id, accepted_at, ip, user_agent, guardian_full_name, guardian_doc_type, guardian_doc_number, guardian_relationship, declaration_accepted, legal_documents(kind, version)",
    )
    .eq("profile_id", profileId)
    .order("id");
  if (error) throw new Error(`consents: ${error.message}`);
  return (data ?? []) as unknown as Array<ConsentRow & { legal_documents: { kind: string; version: number } }>;
}

export async function personalDataOf(client: SupabaseClient, profileId: string) {
  const [personal, health, guardians] = await Promise.all([
    client.from("personal_data").select("*").eq("profile_id", profileId).maybeSingle(),
    client.from("health_data").select("*").eq("profile_id", profileId).maybeSingle(),
    client
      .from("guardians")
      .select("full_name, doc_type, doc_number, relationship, phone, is_primary")
      .eq("athlete_id", profileId)
      .order("created_at"),
  ]);
  if (personal.error || health.error || guardians.error) {
    throw new Error(`personal data: ${(personal.error ?? health.error ?? guardians.error)?.message}`);
  }
  return { personal: personal.data, health: health.data, guardians: guardians.data ?? [] };
}

/** Re-accepts `documentId` for every profile that accepted `previousId` (copying the guardian data). */
async function carryOver(client: SupabaseClient, previousId: string, documentId: string, exclude: string) {
  const [previous, already] = await Promise.all([
    client
      .from("consents")
      .select("profile_id, guardian_full_name, guardian_doc_type, guardian_doc_number, guardian_relationship, declaration_accepted")
      .eq("legal_document_id", previousId),
    client.from("consents").select("profile_id").eq("legal_document_id", documentId),
  ]);
  if (previous.error || already.error) throw new Error(`consents: ${(previous.error ?? already.error)?.message}`);
  const done = new Set((already.data ?? []).map((row) => row.profile_id));
  const rows = new Map<string, Record<string, unknown>>();
  for (const row of previous.data ?? []) {
    if (row.profile_id === exclude || done.has(row.profile_id)) continue;
    rows.set(row.profile_id, { ...row, legal_document_id: documentId });
  }
  if (rows.size === 0) return;
  const { error } = await client.from("consents").insert([...rows.values()]);
  if (error) throw new Error(`consents carry-over: ${error.message}`);
}

/**
 * Publishes a new version of the terms through the service role (S9: "publishing a new
 * version"). Other suites run in parallel against the same database, so the version
 * is scheduled a few seconds ahead and every account that accepted the previous
 * version is carried over before it becomes current; only `profileId` must accept it
 * again. Resolves once the new version is current.
 */
export async function publishNewTermsVersion(client: SupabaseClient, profileId: string): Promise<number> {
  const { data: latest, error } = await client
    .from("legal_documents")
    .select("id, version")
    .eq("kind", "terms")
    .not("published_at", "is", null)
    .order("version", { ascending: false })
    .limit(1)
    .single();
  if (error) throw new Error(`legal_documents: ${error.message}`);

  const version = latest.version + 1;
  const publishedAt = new Date(Date.now() + 4_000);
  const inserted = await client
    .from("legal_documents")
    .insert({
      kind: "terms",
      version,
      title: "Términos y condiciones",
      body: "Texto pendiente de revisión legal.",
      published_at: publishedAt.toISOString(),
    })
    .select("id")
    .single();
  if (inserted.error) throw new Error(`legal_documents: ${inserted.error.message}`);

  await carryOver(client, latest.id, inserted.data.id, profileId);
  await new Promise((resolve) => setTimeout(resolve, Math.max(0, publishedAt.getTime() - Date.now() - 1_000)));
  await carryOver(client, latest.id, inserted.data.id, profileId);
  await new Promise((resolve) => setTimeout(resolve, Math.max(0, publishedAt.getTime() - Date.now() + 250)));
  return version;
}
