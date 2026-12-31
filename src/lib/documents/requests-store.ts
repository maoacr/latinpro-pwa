import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { UUID } from "@/lib/athletes/schema";
import type { Database } from "@/lib/supabase/database.types";

import { type Audience, cleanName, nameError } from "./document";
import type { RequestedDocument, SaveRequestResult, SwitchRequestResult } from "./requests";

/* The lists of requested documents, with the session of the admin: the database checks her and audits. */

type Client = SupabaseClient<Database>;

export async function listRequestedDocuments(session: Client, audience: Audience): Promise<RequestedDocument[]> {
  const { data, error } = await session.rpc("list_requested_documents", { p_audience: audience });
  if (error) throw new Error(`list_requested_documents: ${error.code}`);
  return data;
}

function failure(context: string, code: string): { status: "forbidden" | "error" } {
  if (code === "42501") return { status: "forbidden" };
  console.error(`${context}: ${code}`);
  return { status: "error" };
}

/** Adds one to the list of an audience, or corrects the name of `requestId`. */
export async function saveRequestedDocument(
  session: Client,
  { audience, requestId, name }: { audience: Audience; requestId: string | null; name: string },
): Promise<SaveRequestResult> {
  if (nameError(name)) return { status: "invalid" };
  if (requestId !== null && !UUID.test(requestId)) return { status: "not-found" };
  const { data, error } = await session.rpc("save_requested_document", {
    // Generated types do not know that a parameter may be null.
    p_id: requestId as string,
    p_audience: audience,
    p_name: cleanName(name),
  });
  if (error) return failure("save_requested_document", error.code);
  const answer = data as { status: "saved" | "not_found" } | { status: "exists"; active: boolean };
  if (answer.status === "exists") return { status: answer.active ? "exists" : "switched-off" };
  return { status: answer.status === "not_found" ? "not-found" : "saved" };
}

export async function switchRequestedDocument(
  session: Client,
  requestId: string,
  active: boolean,
): Promise<SwitchRequestResult> {
  if (!UUID.test(requestId)) return { status: "not-found" };
  const { data, error } = await session.rpc("set_requested_document_active", { p_id: requestId, p_active: active });
  if (error) return failure("set_requested_document_active", error.code);
  return { status: data ? "saved" : "not-found" };
}
