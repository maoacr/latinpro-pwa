import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { UUID } from "@/lib/athletes/schema";
import { type Acceptance, type GuardianPrefill, acceptanceArgs, prefill } from "@/lib/onboarding/consent";
import type { Database } from "@/lib/supabase/database.types";

import {
  type AcceptAnswer,
  type CancelResult,
  type Guardian,
  type PendingChange,
  type RequestResult,
  outcomeOf,
  parseChange,
} from "./change";

/*
 * Changes of the main guardian (ADR-0021, L102), with the client of whoever is signed in: the athlete
 * reads hers, an admin all of them, and only the functions of the database write. Errors carry only the
 * table or the function, and the code: never the data of a family.
 */

type Client = SupabaseClient<Database>;

const GUARDIAN_COLUMNS =
  "id, updated_at, is_primary, full_name, first_name, second_name, first_surname, second_surname, doc_type, doc_number, relationship, phone";

/** The guardians as a form showed them: the database refuses a change made over others. */
export type GuardiansSeen = Array<{ id: string; updated_at: string }>;

async function loadRows(client: Client, athleteId: string) {
  const { data, error } = await client
    .from("guardians")
    .select(GUARDIAN_COLUMNS)
    .eq("athlete_id", athleteId)
    .order("is_primary", { ascending: false });
  if (error) throw new Error(`guardians: ${error.code}`);
  return data;
}

type Row = Awaited<ReturnType<typeof loadRows>>[number];
const guardianOf = ({ id, full_name, relationship, phone, is_primary }: Row): Guardian => ({
  id,
  name: full_name,
  relationship,
  phone,
  isMain: is_primary,
});

/** The main one first. */
export async function loadGuardians(client: Client, athleteId: string) {
  const rows = await loadRows(client, athleteId);
  return {
    guardians: rows.map(guardianOf),
    seen: rows.map(({ id, updated_at }): GuardiansSeen[number] => ({ id, updated_at })),
  };
}

/** The change that waits, and what is known of the new guardian for the sheet where she accepts. */
export async function loadPendingChange(
  client: Client,
  athleteId: string,
): Promise<(PendingChange & { prefill: GuardianPrefill }) | null> {
  const { data: row, error } = await client
    .from("guardian_changes")
    .select(
      "id, requested_at, guardian_id, keep_id, full_name, first_name, second_name, first_surname, second_surname, relationship, phone, requester:profiles!guardian_changes_requested_by_fkey(first_name, first_surname)",
    )
    .eq("athlete_id", athleteId)
    .eq("status", "pending")
    .maybeSingle();
  if (error) throw new Error(`guardian_changes: ${error.code}`);
  if (!row) return null;

  const rows = await loadRows(client, athleteId);
  const next = rows.find(({ id }) => id === row.guardian_id) ?? { ...row, doc_type: null, doc_number: null };
  return {
    id: row.id,
    next: { name: next.full_name ?? "", relationship: next.relationship ?? "", phone: next.phone ?? "" },
    ...outcomeOf(rows.map(guardianOf), { guardianId: row.guardian_id ?? "", keepId: row.keep_id ?? "" }),
    requestedAt: row.requested_at,
    requestedBy: row.requester && `${row.requester.first_name} ${row.requester.first_surname}`,
    prefill: prefill(next),
  };
}

/** An admin asks for the change. "changed" also when another one is already waiting. */
export async function requestChange(
  session: Client,
  athleteId: string,
  values: unknown,
  seen: GuardiansSeen,
): Promise<RequestResult> {
  if (!UUID.test(athleteId)) return { status: "error" };
  const parsed = parseChange(values);
  if (!parsed.success) return { status: "invalid", fieldErrors: parsed.fieldErrors };
  const { guardianId, keepId, other } = parsed.data;
  const { data, error } = await session.rpc("request_guardian_change", {
    p_athlete_id: athleteId,
    p_seen: seen,
    p_values: {
      guardian_id: guardianId,
      keep_id: keepId,
      ...(other && {
        first_name: other.firstName,
        second_name: other.secondName,
        first_surname: other.firstSurname,
        second_surname: other.secondSurname,
        relationship: other.relationship,
        phone: other.phone,
      }),
    },
  });
  if (error) throw new Error(`request_guardian_change: ${error.code}`);
  return { status: data === "saved" || data === "changed" ? data : "error" };
}

/** Taking back twice is the same as once. */
export async function cancelChange(session: Client, changeId: string): Promise<CancelResult> {
  if (!UUID.test(changeId)) return { status: "error" };
  const { data, error } = await session.rpc("cancel_guardian_change", { p_change_id: changeId });
  if (error) throw new Error(`cancel_guardian_change: ${error.code}`);
  return { status: data === "cancelled" || data === "accepted" ? data : "error" };
}

/** The new guardian accepts the terms, and the database changes the guardians with it, all or nothing. */
export async function acceptChange(client: Client, changeId: string, acceptance: Acceptance): Promise<AcceptAnswer> {
  const { data, error } = await client.rpc("accept_guardian_change", {
    p_change_id: changeId,
    ...acceptanceArgs(acceptance),
  });
  if (error) throw new Error(`accept_guardian_change: ${error.code}`);
  if (data !== "accepted" && data !== "changed" && data !== "cancelled") {
    throw new Error("accept_guardian_change: unexpected answer");
  }
  return data;
}

/** "Hacerlo después": it waits in "Inicio" and "Mi cuenta". */
export async function postponeChange(client: Client, changeId: string): Promise<void> {
  const { error } = await client.rpc("postpone_guardian_change", { p_change_id: changeId });
  if (error) throw new Error(`postpone_guardian_change: ${error.code}`);
}
