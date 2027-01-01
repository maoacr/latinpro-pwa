import type { SupabaseClient } from "@supabase/supabase-js";

import { type Role, type TestAccount, answerImageUse, createAccount, latestLegalDocumentIds } from "./local-supabase";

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

type SeededGuardian = {
  full_name: string;
  first_name: string;
  second_name: string | null;
  first_surname: string;
  second_surname: string | null;
  relationship: string;
  phone: string;
};

/**
 * A minor who already uses the app: her main guardian accepted the terms, with the document, and gave
 * the permission of her photos. The main one goes first.
 */
export async function createMinorInUse(
  client: SupabaseClient,
  { username, guardians: [main, ...others] }: {
    username: string;
    guardians: [SeededGuardian & { doc_type: string; doc_number: string }, ...SeededGuardian[]];
  },
): Promise<TestAccount> {
  const account = await createFirstLoginAccount(client, { username, role: "athlete", minor: true });
  const documentIds = await latestLegalDocumentIds(client);
  // The guardians first: nobody completes the data of a minor without a main one.
  const saved = [
    await client.from("guardians").insert({ ...main, athlete_id: account.id, is_primary: true }),
    ...(await Promise.all(
      others.map((guardian) => client.from("guardians").insert({ ...guardian, athlete_id: account.id, is_primary: false })),
    )),
    await client.from("personal_data").insert({
      profile_id: account.id,
      birth_date: "2014-03-14",
      address: "Calle E2E",
      neighborhood: "Centro",
      city: "Fusagasugá",
      emergency_name: "Contacto E2E",
      emergency_phone: "3000000000",
      completed_at: new Date().toISOString(),
    }),
    await client.from("consents").insert(
      documentIds.map((id) => ({
        profile_id: account.id,
        legal_document_id: id,
        guardian_full_name: main.full_name,
        guardian_first_name: main.first_name,
        guardian_second_name: main.second_name,
        guardian_first_surname: main.first_surname,
        guardian_second_surname: main.second_surname,
        guardian_doc_type: main.doc_type,
        guardian_doc_number: main.doc_number,
        guardian_relationship: main.relationship,
        declaration_accepted: true,
      })),
    ),
  ];
  const failed = saved.find(({ error }) => error);
  if (failed?.error) throw new Error(`minor ${username}: ${failed.error.message}`);
  await answerImageUse(client, account.id, true);
  return account;
}

type ConsentRow = {
  profile_id: string;
  legal_document_id: string;
  accepted_at: string;
  ip: string | null;
  user_agent: string | null;
  guardian_full_name: string | null;
  guardian_first_name: string | null;
  guardian_second_name: string | null;
  guardian_first_surname: string | null;
  guardian_second_surname: string | null;
  guardian_doc_type: string | null;
  guardian_doc_number: string | null;
  guardian_relationship: string | null;
  declaration_accepted: boolean;
};

export async function consentsOf(client: SupabaseClient, profileId: string) {
  const { data, error } = await client
    .from("consents")
    .select(
      "profile_id, legal_document_id, accepted_at, ip, user_agent, guardian_full_name, guardian_first_name, guardian_second_name, guardian_first_surname, guardian_second_surname, guardian_doc_type, guardian_doc_number, guardian_relationship, declaration_accepted, legal_documents(kind, version)",
    )
    .eq("profile_id", profileId)
    .order("id");
  if (error) throw new Error(`consents: ${error.message}`);
  return (data ?? []) as unknown as Array<ConsentRow & { legal_documents: { kind: string; version: number } }>;
}

/** Her answers about photos and videos (ADR-0040), the oldest first. */
export async function imageAnswersOf(client: SupabaseClient, profileId: string) {
  const { data, error } = await client
    .from("image_authorizations")
    .select("id, authorized, ip, declaration_accepted, opinion_heard, signer_name, signature_method")
    .eq("profile_id", profileId)
    .order("id");
  if (error) throw new Error(`image_authorizations: ${error.message}`);
  return data;
}

/** An adult who already uses the app and was never asked about her photos (ADR-0040). */
export async function completeWithoutAnswer(client: SupabaseClient, profileId: string) {
  const consents = await client
    .from("consents")
    .insert((await latestLegalDocumentIds(client)).map((id) => ({ profile_id: profileId, legal_document_id: id })));
  if (consents.error) throw new Error(`consents: ${consents.error.message}`);
  const personal = await client
    .from("personal_data")
    .insert({
      profile_id: profileId,
      birth_date: "2000-01-01",
      address: "Calle E2E",
      neighborhood: "Centro",
      city: "Fusagasugá",
      emergency_name: "Contacto E2E",
      emergency_phone: "3000000000",
      completed_at: new Date().toISOString(),
    });
  if (personal.error) throw new Error(`personal_data: ${personal.error.message}`);
}

export async function personalDataOf(client: SupabaseClient, profileId: string) {
  const [personal, health, guardians] = await Promise.all([
    client.from("personal_data").select("*").eq("profile_id", profileId).maybeSingle(),
    client.from("health_data").select("*").eq("profile_id", profileId).maybeSingle(),
    client
      .from("guardians")
      .select("full_name, first_name, second_name, first_surname, second_surname, doc_type, doc_number, relationship, phone, is_primary")
      .eq("athlete_id", profileId)
      .order("created_at"),
  ]);
  if (personal.error || health.error || guardians.error) {
    throw new Error(`personal data: ${(personal.error ?? health.error ?? guardians.error)?.message}`);
  }
  return { personal: personal.data, health: health.data, guardians: guardians.data ?? [] };
}

/**
 * Publishes a new version of the terms, current right away, through the service role
 * (S9: "publishing a new version"). Every account that accepted the previous version
 * must accept it again, so only terms-version.spec.ts calls it, in its own Playwright
 * project that runs after every other spec (playwright.config.ts).
 */
export async function publishNewTermsVersion(client: SupabaseClient): Promise<number> {
  const { data: latest, error } = await client
    .from("legal_documents")
    .select("version")
    .eq("kind", "terms")
    .not("published_at", "is", null)
    .order("version", { ascending: false })
    .limit(1)
    .single();
  if (error) throw new Error(`legal_documents: ${error.message}`);

  const version = latest.version + 1;
  const inserted = await client
    .from("legal_documents")
    .insert({
      kind: "terms",
      version,
      title: "Términos y condiciones",
      body: "Texto pendiente de revisión legal.",
      // A second back absorbs clock skew between this process and the database.
      published_at: new Date(Date.now() - 1_000).toISOString(),
    })
    .select("id")
    .single();
  if (inserted.error) throw new Error(`legal_documents: ${inserted.error.message}`);
  return version;
}
