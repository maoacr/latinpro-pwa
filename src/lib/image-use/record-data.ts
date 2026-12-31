import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

import type { SignatureMethod } from "./answer";
import type { ImageRecord } from "./record";
import { recordPdf } from "./record-pdf";
import { readSignature } from "./signature-store";

type Client = SupabaseClient<Database>;

/**
 * The record of one signed permission, read with the session of whoever asks: the athlete, or an
 * admin. Null for anybody else, and for an answer that is not a yes (ADR-0040).
 */
export async function imageRecordPdf(session: Client, id: number): Promise<Uint8Array | null> {
  const { data, error } = await session.rpc("image_authorization_record", { p_id: id });
  if (error) throw new Error(`image_authorization_record: ${error.code}`);
  const [row] = data;
  if (!row) return null;
  // The generated types do not know which columns may be null.
  const { withdrawn_at, ip, user_agent, signer_relationship } = row as {
    [K in "withdrawn_at" | "ip" | "user_agent" | "signer_relationship"]: string | null;
  };
  const record: ImageRecord = {
    title: row.title,
    version: row.version,
    body: row.body,
    answeredAt: row.answered_at,
    withdrawnAt: withdrawn_at,
    ip,
    userAgent: user_agent,
    method: row.signature_method as SignatureMethod,
    signer: {
      name: row.signer_name,
      docType: row.signer_doc_type,
      docNumber: row.signer_doc_number,
      relationship: signer_relationship,
    },
    athlete: { name: row.athlete_name, docType: row.athlete_doc_type, docNumber: row.athlete_doc_number },
    evidence: row.evidence_sha256,
    intact: row.intact,
  };
  return recordPdf(record, await readSignature(session, row.signature_path));
}
