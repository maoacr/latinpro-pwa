import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { UUID } from "@/lib/athletes/schema";
import type { Database } from "@/lib/supabase/database.types";

import { type CorrectDocumentResult, type DocumentField, type DocumentRole, parseDocument } from "./document";
import { firstErrors } from "./identity-schema";

/*
 * Corrects the document of an athlete, a coach or another admin with the admin's own session (L86,
 * L97). It is one
 * database function: it checks the active admin and changes the document, the password, the
 * open sessions and the audit together, or nothing (ADR-0007).
 *
 * The number is the password: only the code of a failure is logged, because the message or
 * the details of Postgres could quote it.
 */

const LOG_PREFIX = "correctDocument";

const answerSchema = z.object({ status: z.enum(["saved", "duplicate", "not_found"]) });

export async function correctDocument(
  session: SupabaseClient<Database>,
  role: DocumentRole,
  profileId: string,
  values: unknown,
): Promise<CorrectDocumentResult> {
  if (!UUID.test(profileId)) return { status: "not-found" };
  const parsed = parseDocument(role, values);
  if (!parsed.success) return { status: "invalid", fieldErrors: firstErrors<DocumentField>(parsed.error) };

  const { data, error } = await session.rpc("correct_document", {
    p_profile_id: profileId,
    p_doc_type: parsed.data.docType,
    p_doc_number: parsed.data.docNumber,
  });
  if (error) {
    if (error.code === "42501") return { status: "forbidden" };
    console.error(`${LOG_PREFIX}: ${error.code}`);
    return { status: "error" };
  }
  const answer = answerSchema.safeParse(data);
  if (!answer.success) {
    console.error(`${LOG_PREFIX}: unexpected answer`);
    return { status: "error" };
  }
  return { status: answer.data.status === "not_found" ? "not-found" : answer.data.status };
}
