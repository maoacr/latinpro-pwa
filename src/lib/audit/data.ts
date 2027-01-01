import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { searchTerms } from "@/lib/athletes/filters";
import { bogotaDate } from "@/lib/attendance/dates";
import { personMatches } from "@/lib/people/search";
import type { Database } from "@/lib/supabase/database.types";

import { type AuditEntry, auditEntries } from "./describe";
import type { AuditFilters } from "./filters";
import { auditPageSchema } from "./step";

/*
 * Read of "Auditoría" (ADR-0036, L99) with the client of the signed-in admin: the database
 * function checks the role. Only the words leave the server, never the rows of the log.
 */

type Client = SupabaseClient<Database>;

export const AUDIT_PAGE = 30;

/** Everybody whose name or username has every word of the search; null without a search. */
async function findPeople(client: Client, q: string): Promise<string[] | null> {
  const terms = searchTerms(q);
  if (!terms.length) return q ? [] : null;
  let query = client.from("profiles").select("id");
  for (const term of terms) query = query.or(personMatches(term));
  const { data, error } = await query;
  if (error) throw new Error(`profiles: ${error.code}`);
  return data.map(({ id }) => id);
}

/** One page of the log, last first, and whether there are more. */
export async function loadAudit(
  client: Client,
  { area, q, from, to, page }: AuditFilters,
  now: Date,
): Promise<{ entries: AuditEntry[]; hasMore: boolean }> {
  const people = await findPeople(client, q);
  if (people?.length === 0) return { entries: [], hasMore: false };
  const { data, error } = await client.rpc("audit_entries", {
    p_area: area ?? undefined,
    p_people: people ?? undefined,
    p_from: from || undefined,
    p_to: to || undefined,
    p_limit: AUDIT_PAGE + 1,
    p_offset: (page - 1) * AUDIT_PAGE,
  });
  if (error) throw new Error(`audit_entries: ${error.code}`);
  const answer = auditPageSchema.parse(data);
  return {
    hasMore: answer.entries.length > AUDIT_PAGE,
    entries: auditEntries({ ...answer, entries: answer.entries.slice(0, AUDIT_PAGE) }, bogotaDate(now)),
  };
}
