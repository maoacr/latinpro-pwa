import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { DocType } from "@/lib/accounts/doc-types";
import { type PersonNameValues, fullName, nameValues } from "@/lib/people/full-name";
import type { Database } from "@/lib/supabase/database.types";

import type { ParsedConsent } from "./schema";

/*
 * Consent data (S9, ADR-0021), read and written with the signed-in user's client
 * (RLS: she reads the published documents and her own consents and inserts her own).
 * Errors carry only the Postgres error code: never personal data.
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

export type GuardianPrefill = {
  name: PersonNameValues;
  docType: DocType | "";
  docNumber: string;
  relationship: string;
};

export type ConsentContext = {
  isMinor: boolean;
  /** Latest published version of each kind (terms first). */
  documents: LegalDocument[];
  /** "new-version": the user accepted an older version before (design "nueva version"). */
  variant: "first" | "new-version";
  /** Guardian data of the latest consent, to prefill the new-version form. */
  guardian: GuardianPrefill | null;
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
  const [profile, documents, consents] = await Promise.all([
    client.from("profiles").select("is_minor").eq("id", userId).maybeSingle(),
    currentConsentDocuments(client),
    client
      .from("consents")
      .select(
        "legal_document_id, guardian_full_name, guardian_first_name, guardian_second_name, guardian_first_surname, guardian_second_surname, guardian_doc_type, guardian_doc_number, guardian_relationship",
      )
      .eq("profile_id", userId)
      .order("id", { ascending: false }),
  ]);
  if (profile.error) throw new Error(`profiles: ${profile.error.code}`);
  if (consents.error) throw new Error(`consents: ${consents.error.code}`);

  const rows = consents.data ?? [];
  const last = rows.find((row) => row.guardian_full_name);
  return {
    isMinor: profile.data?.is_minor ?? true,
    documents,
    variant: rows.length > 0 ? "new-version" : "first",
    guardian: last
      ? {
          name: nameValues(
            {
              firstName: last.guardian_first_name,
              secondName: last.guardian_second_name,
              firstSurname: last.guardian_first_surname,
              secondSurname: last.guardian_second_surname,
            },
            last.guardian_full_name,
          ),
          docType: last.guardian_doc_type ?? "",
          docNumber: last.guardian_doc_number ?? "",
          relationship: last.guardian_relationship ?? "",
        }
      : null,
  };
}

/**
 * Records one acceptance per current document (terms and data policy) with the
 * evidence of ADR-0021. The server time is set by the database.
 */
export async function recordConsents(
  client: Client,
  input: {
    userId: string;
    documentIds: string[];
    ip: string | null;
    userAgent: string | null;
    consent: ParsedConsent;
  },
): Promise<void> {
  const { guardian } = input.consent;
  const rows = input.documentIds.map((legalDocumentId) => ({
    profile_id: input.userId,
    legal_document_id: legalDocumentId,
    ip: input.ip,
    user_agent: input.userAgent ? input.userAgent.slice(0, 512) : null,
    guardian_full_name: guardian ? fullName(guardian.name) : null,
    guardian_first_name: guardian?.name.firstName ?? null,
    guardian_second_name: guardian?.name.secondName ?? null,
    guardian_first_surname: guardian?.name.firstSurname ?? null,
    guardian_second_surname: guardian?.name.secondSurname ?? null,
    guardian_doc_type: guardian?.docType ?? null,
    guardian_doc_number: guardian?.docNumber ?? null,
    guardian_relationship: guardian?.relationship ?? null,
    declaration_accepted: guardian !== null,
  }));
  const { error } = await client.from("consents").insert(rows);
  if (error) throw new Error(`consents: ${error.code}`);
}
