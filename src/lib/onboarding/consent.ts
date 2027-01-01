import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { DocType } from "@/lib/accounts/doc-types";
import { type PersonNameValues, nameValues } from "@/lib/people/full-name";
import type { Database } from "@/lib/supabase/database.types";

import type { ConsentSeen, ParsedConsent } from "./schema";

/*
 * Consent data (S9, ADR-0021), read and written with the signed-in user's client
 * (RLS: she reads the published documents, her own consents and her guardians; she accepts
 * through accept_terms()). Errors carry only the Postgres error code: never personal data.
 */

type Client = SupabaseClient<Database>;
export type LegalKind = Database["public"]["Enums"]["legal_document_kind"];

/** What everybody accepts to enter; the photos and videos are answered apart (ADR-0040). */
export type ConsentKind = Exclude<LegalKind, "image_use_minor" | "image_use_adult">;
const CONSENT_KINDS: readonly ConsentKind[] = ["terms", "data_policy"];

export type LegalDocument<Kind extends LegalKind = ConsentKind> = {
  id: string;
  kind: Kind;
  version: number;
  title: string;
  body: string;
};

/** A guardian as the terms sheet writes her in: what is missing is an empty text. */
export type GuardianPrefill = {
  name: PersonNameValues;
  docType: DocType | "";
  docNumber: string;
  relationship: string;
};

/** A guardian that is already registered (ADR-0022). */
export type RegisteredGuardian = GuardianPrefill & { id: string; fullName: string; phone: string };

export type ConsentContext = {
  isMinor: boolean;
  /** Latest published version of each kind (terms first). */
  documents: LegalDocument[];
  /** "new-version": the user accepted an older version before (design "nueva version"). */
  variant: "first" | "new-version";
  /** The registered guardians of a minor, the main one first. */
  guardians: RegisteredGuardian[];
  /** Who accepted the last time, when she is not one of them. */
  lastGuardian: GuardianPrefill | null;
  /** Whoever accepts becomes the main guardian: until the first login is finished (ADR-0021). */
  becomesMain: boolean;
  seen: ConsentSeen;
};

/** Latest published version of each kind, in the order they are asked for. */
export async function currentDocuments<Kind extends LegalKind>(
  client: Client,
  kinds: readonly Kind[],
): Promise<LegalDocument<Kind>[]> {
  const { data, error } = await client
    .from("legal_documents")
    .select("id, kind, version, title, body, published_at")
    .in("kind", kinds)
    .not("published_at", "is", null)
    .lte("published_at", new Date().toISOString())
    .order("version", { ascending: false });
  if (error) throw new Error(`legal_documents: ${error.code}`);

  return kinds.flatMap((kind) => {
    const row = data.find((document) => document.kind === kind);
    return row ? [{ id: row.id, kind, version: row.version, title: row.title, body: row.body }] : [];
  });
}

export const currentConsentDocuments = (client: Client) => currentDocuments(client, CONSENT_KINDS);

export async function loadConsentContext(client: Client, userId: string): Promise<ConsentContext> {
  const [profile, documents, consents, guardians, personal] = await Promise.all([
    client.from("profiles").select("is_minor").eq("id", userId).maybeSingle(),
    currentConsentDocuments(client),
    client
      .from("consents")
      .select(
        "full_name:guardian_full_name, first_name:guardian_first_name, second_name:guardian_second_name, first_surname:guardian_first_surname, second_surname:guardian_second_surname, doc_type:guardian_doc_type, doc_number:guardian_doc_number, relationship:guardian_relationship",
      )
      .eq("profile_id", userId)
      .order("id", { ascending: false }),
    client
      .from("guardians")
      .select(
        "id, updated_at, phone, full_name, first_name, second_name, first_surname, second_surname, doc_type, doc_number, relationship",
      )
      .eq("athlete_id", userId)
      .order("is_primary", { ascending: false }),
    client.from("personal_data").select("completed_at").eq("profile_id", userId).maybeSingle(),
  ]);
  if (profile.error) throw new Error(`profiles: ${profile.error.code}`);
  if (consents.error) throw new Error(`consents: ${consents.error.code}`);
  if (guardians.error) throw new Error(`guardians: ${guardians.error.code}`);
  if (personal.error) throw new Error(`personal_data: ${personal.error.code}`);

  const isMinor = profile.data?.is_minor ?? true;
  const registered = isMinor ? guardians.data : [];
  const last = consents.data.find((row) => row.full_name);
  // By document and not by name: the same person may write her name in another way.
  const isRegistered = registered.some(
    (row) => row.doc_number === last?.doc_number && row.doc_type === last?.doc_type,
  );
  return {
    isMinor,
    documents,
    variant: consents.data.length > 0 ? "new-version" : "first",
    guardians: registered.map((row) => ({
      ...prefill(row),
      id: row.id,
      fullName: row.full_name,
      phone: row.phone,
    })),
    lastGuardian: last && !isRegistered ? prefill(last) : null,
    becomesMain: !personal.data?.completed_at,
    seen: {
      isMinor,
      documents: documents.map(({ id }) => id),
      guardians: registered.map(({ id, updated_at }) => ({ id, updated_at })),
    },
  };
}

type GuardianRow = {
  full_name: string | null;
  first_name: string | null;
  second_name: string | null;
  first_surname: string | null;
  second_surname: string | null;
  doc_type: DocType | null;
  doc_number: string | null;
  relationship: string | null;
};

export const prefill = (row: GuardianRow): GuardianPrefill => ({
  name: nameValues(
    {
      firstName: row.first_name,
      secondName: row.second_name,
      firstSurname: row.first_surname,
      secondSurname: row.second_surname,
    },
    row.full_name,
  ),
  docType: row.doc_type ?? "",
  docNumber: row.doc_number ?? "",
  relationship: row.relationship ?? "",
});

export type Acceptance = {
  seen: ConsentSeen;
  ip: string | null;
  userAgent: string | null;
  consent: ParsedConsent;
};

/** The arguments that accept_terms() and accept_guardian_change() share. */
export const acceptanceArgs = ({ seen, ip, userAgent, consent: { guardian } }: Acceptance) => ({
  p_seen: { is_minor: seen.isMinor, documents: seen.documents, guardians: seen.guardians },
  p_guardian: guardian && {
    guardian_id: guardian.id,
    keep_id: guardian.keepId,
    first_name: guardian.name.firstName,
    second_name: guardian.name.secondName,
    first_surname: guardian.name.firstSurname,
    second_surname: guardian.name.secondSurname,
    relationship: guardian.relationship,
    doc_type: guardian.docType,
    doc_number: guardian.docNumber,
    // The form does not go on without it.
    declaration_accepted: true,
  },
  p_ip: ip ?? undefined,
  p_user_agent: userAgent ?? undefined,
});

/**
 * Accepts the documents on the screen with the evidence of ADR-0021, and settles who the guardians
 * are. The database does both together, sets the time, and answers "changed" when what the screen
 * showed is not what is saved now.
 */
export async function acceptTerms(client: Client, acceptance: Acceptance): Promise<"accepted" | "changed"> {
  const { data, error } = await client.rpc("accept_terms", acceptanceArgs(acceptance));
  if (error) throw new Error(`accept_terms: ${error.code}`);
  if (data !== "accepted" && data !== "changed") throw new Error("accept_terms: unexpected answer");
  return data;
}
