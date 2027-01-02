import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { Slot, Weekday } from "@/lib/groups/week";
import { compareSlots } from "@/lib/groups/week";
import { personalizedClassSchema } from "@/lib/personalized/data";
import type { Database, Json } from "@/lib/supabase/database.types";

import {
  CHANGE_FORBIDDEN,
  type ChangeResult,
  type CoachWeek,
  type Confirmation,
  type GroupClassChange,
  type HoursException,
  type Owner,
} from "./hours";

/*
 * Hours, closures and make-ups with the client of the signed-in user (ADR-0038). RLS lets
 * everybody read the academy's and a coach her own; only the functions write, and they
 * check the admin. Errors carry only names and codes.
 */

type Client = SupabaseClient<Database>;

const hhmm = (value: string | null) => value?.slice(0, 5) ?? null;

export async function loadWeeklyHours(client: Client, owner: Owner): Promise<Slot[]> {
  const query = client.from("weekly_hours").select("weekday, starts_at, ends_at");
  const { data, error } = await (owner === null ? query.is("coach_id", null) : query.eq("coach_id", owner));
  if (error) throw new Error(`weekly_hours: ${error.code}`);
  return data
    .map((row) => ({
      weekday: row.weekday as Weekday,
      startsAt: row.starts_at.slice(0, 5),
      endsAt: row.ends_at.slice(0, 5),
    }))
    .sort(compareSlots);
}

/** The usual week of a coach, and whose it is (L81). */
export async function loadCoachWeek(client: Client, coachId: string): Promise<CoachWeek> {
  const [own, out] = await Promise.all([
    loadWeeklyHours(client, coachId),
    client.from("coaches_without_personalized").select("id").eq("id", coachId).maybeSingle(),
  ]);
  if (out.error) throw new Error(`coaches_without_personalized: ${out.error.code}`);
  if (out.data) return { source: "none", hours: [] };
  if (own.length) return { source: "own", hours: own };
  return { source: "academy", hours: await loadWeeklyHours(client, null) };
}

/** Dates that are not usual, from `from` on, in order. */
export async function loadExceptions(client: Client, owner: Owner, from: string): Promise<HoursException[]> {
  const query = client
    .from("hours_exceptions")
    .select("id, kind, from_date, to_date, starts_at, ends_at, reason")
    .gte("to_date", from)
    .order("from_date", { ascending: true })
    .order("starts_at", { ascending: true, nullsFirst: true });
  const { data, error } = await (owner === null ? query.is("coach_id", null) : query.eq("coach_id", owner));
  if (error) throw new Error(`hours_exceptions: ${error.code}`);
  return data.map((row) => ({
    id: row.id,
    kind: row.kind,
    fromDate: row.from_date,
    toDate: row.to_date,
    startsAt: hhmm(row.starts_at),
    endsAt: hhmm(row.ends_at),
    reason: row.reason,
  }));
}

/** Coaches who take no personalized classes: the admin is told when assigning one (L109). */
export async function coachesWithoutPersonalized(client: Client): Promise<Set<string>> {
  const { data, error } = await client.from("coaches_without_personalized").select("id");
  if (error) throw new Error(`coaches_without_personalized: ${error.code}`);
  return new Set(data.map(({ id }) => id));
}

const changesSchema = z.array(
  z.object({
    id: z.string(),
    groupId: z.string(),
    groupName: z.string(),
    date: z.string(),
    startsAt: z.string(),
    endsAt: z.string(),
    reason: z.string(),
    makeup: z.boolean(),
    makeupDate: z.string().nullable(),
    makeupStartsAt: z.string().nullable(),
    makeupEndsAt: z.string().nullable(),
  }),
);

/** Cancelled group classes and make-ups from `from` on: all for an admin, of her groups for the others. */
export async function loadGroupChanges(client: Client, from: string): Promise<GroupClassChange[]> {
  const { data, error } = await client.rpc("group_class_changes", { p_from: from });
  if (error) throw new Error(`group_class_changes: ${error.code}`);
  return changesSchema.parse(data);
}

/* -- Changes -------------------------------------------------------------------------- */

const confirmSchema = z.object({
  classes: z.array(personalizedClassSchema.extend({ keepsClass: z.boolean() })).default([]),
  groupClasses: z.array(z.object({ name: z.string(), count: z.number() })).default([]),
  groups: z
    .array(z.object({ name: z.string(), weekday: z.number(), startsAt: z.string(), endsAt: z.string() }))
    .default([]),
});

/** What the answers other than "saved" and "confirm" say. */
const MESSAGES: Record<string, string> = {
  forbidden: CHANGE_FORBIDDEN,
  not_found: "Esa fecha o esa clase ya no existe. Recarga la página.",
  in_use: "Una de sus reposiciones ya tiene asistencia, así que no se puede quitar.",
  marked: "Esa clase ya tiene asistencia y no se puede cambiar.",
  past: "Elige una fecha y una hora que no hayan pasado.",
  closed: "La academia no abre a esa hora. Elige otra.",
  group_busy: "El grupo ya tiene clase a esa hora. Elige otra.",
};

type Answer = { data: unknown; error: { code: string } | null };

/** The answer of any of the functions that can take a class away, in the words of its screen. */
export function toChangeResult(name: string, { data, error }: Answer, messages = MESSAGES): ChangeResult {
  if (error) {
    if (error.code === "42501") return { status: "error", message: messages.forbidden };
    console.error(`${name}: ${error.code}`);
    return { status: "error" };
  }
  const { status } = z.object({ status: z.string() }).parse(data);
  if (status === "saved") return { status };
  if (status === "confirm") return { status, affected: confirmSchema.parse(data) };
  return { status: "error", message: messages[status] };
}

/** `hours`: null makes a coach follow the academy, and none takes her out of the personalized classes. */
export async function saveWeeklyHours(
  client: Client,
  owner: Owner,
  hours: readonly Slot[] | null,
  confirmation: Confirmation | null,
): Promise<ChangeResult> {
  return toChangeResult(
    "save_weekly_hours",
    await client.rpc("save_weekly_hours", {
      // The generated types do not know that a null coach is the academy, nor null hours.
      p_coach_id: owner as string,
      p_hours: (hours?.map(({ weekday, startsAt, endsAt }) => ({ weekday, starts_at: startsAt, ends_at: endsAt })) ??
        null) as Json,
      p_confirmed: confirmation?.classIds,
    }),
  );
}

export async function saveException(
  client: Client,
  owner: Owner,
  exception: Omit<HoursException, "id">,
  confirmation: Confirmation | null,
): Promise<ChangeResult> {
  return toChangeResult(
    "save_hours_exception",
    await client.rpc("save_hours_exception", {
      p_coach_id: owner as string,
      p_kind: exception.kind,
      p_from: exception.fromDate,
      p_to: exception.toDate,
      p_starts_at: exception.startsAt ?? undefined,
      p_ends_at: exception.endsAt ?? undefined,
      p_reason: exception.reason ?? undefined,
      p_makeup: confirmation?.makeup ?? undefined,
      p_confirmed: confirmation?.classIds,
    }),
  );
}

export async function deleteException(
  client: Client,
  id: string,
  confirmation: Confirmation | null,
): Promise<ChangeResult> {
  return toChangeResult(
    "delete_hours_exception",
    await client.rpc("delete_hours_exception", { p_id: id, p_confirmed: confirmation?.classIds }),
  );
}

export async function cancelGroupClass(
  client: Client,
  groupId: string,
  { date, startsAt, reason, makeup }: { date: string; startsAt: string; reason: string; makeup: boolean },
): Promise<ChangeResult> {
  return toChangeResult(
    "cancel_group_class",
    await client.rpc("cancel_group_class", {
      p_group_id: groupId,
      p_class_date: date,
      p_starts_at: startsAt,
      p_reason: reason,
      p_makeup: makeup,
    }),
  );
}

export async function scheduleMakeup(
  client: Client,
  id: string,
  { makeup, date, startsAt }: { makeup: boolean; date: string | null; startsAt: string | null },
  confirmation: Confirmation | null,
): Promise<ChangeResult> {
  return toChangeResult(
    "schedule_makeup",
    await client.rpc("schedule_makeup", {
      p_id: id,
      p_makeup: makeup,
      p_date: date ?? undefined,
      p_starts_at: startsAt ?? undefined,
      p_confirmed: confirmation?.classIds,
    }),
  );
}
