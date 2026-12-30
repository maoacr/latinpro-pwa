import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { Database } from "@/lib/supabase/database.types";
import { MODALITIES } from "@/lib/training/scope";

import {
  ATTENDANCE_STATUSES,
  type AthleteMonth,
  type AttendanceClass,
  BOARD_DAYS,
  type ClassRef,
  type LogEntry,
  classKey,
} from "./classes";
import { type MarkResult, type RejectReason, type SyncRequest } from "./marks";

/*
 * Attendance reads and writes with the client of the signed-in user. The database
 * functions check the role and return each coach only her own groups. Errors carry only
 * function names and codes.
 */

type Client = SupabaseClient<Database>;

const status = z.enum(ATTENDANCE_STATUSES).nullable();
const markFields = { markedAt: z.string().nullable(), markedBy: z.string().nullable() };

const boardSchema = z.array(
  z.object({
    groupId: z.string(),
    groupName: z.string(),
    discipline: z.string(),
    hasLevels: z.boolean(),
    modality: z.enum(MODALITIES),
    level: z.number().nullable(),
    coachId: z.string(),
    coachName: z.string(),
    date: z.string(),
    startsAt: z.string(),
    endsAt: z.string(),
    athletes: z.array(z.object({ id: z.string(), name: z.string(), status, ...markFields })),
  }),
);

export async function loadBoard(client: Client, range: { from: string; to: string }): Promise<AttendanceClass[]> {
  const { data, error } = await client.rpc("attendance_board", { p_from: range.from, p_to: range.to });
  if (error) throw new Error(`attendance_board: ${error.code}`);
  return boardSchema.parse(data);
}

/** Setting attendance_coach_days: days a coach has to mark a class, its own day included. */
export async function loadCoachDays(client: Client): Promise<number> {
  const { data, error } = await client
    .from("settings")
    .select("value")
    .eq("key", "attendance_coach_days")
    .maybeSingle();
  if (error) throw new Error(`settings: ${error.code}`);
  const value = Number(data?.value);
  return Number.isInteger(value) && value > 0 ? value : BOARD_DAYS.before + 1;
}

const monthSchema = z.object({
  paidClasses: z.number().nullable(),
  classes: z.array(
    z.object({
      groupId: z.string().nullable(),
      groupName: z.string(),
      date: z.string(),
      startsAt: z.string(),
      status,
      ...markFields,
    }),
  ),
});

/** `month`: any day of it, "YYYY-MM-DD". */
export async function loadAthleteMonth(client: Client, athleteId: string, month: string): Promise<AthleteMonth> {
  const { data, error } = await client.rpc("athlete_attendance", { p_athlete_id: athleteId, p_month: month });
  if (error) throw new Error(`athlete_attendance: ${error.code}`);
  return monthSchema.parse(data);
}

const logSchema = z.array(
  z.object({
    id: z.number(),
    athleteName: z.string(),
    from: status,
    to: status,
    markedAt: z.string(),
    markedBy: z.string().nullable(),
  }),
);

/** Changes of a class, or null when who asks is not an admin. */
export async function loadLog(client: Client, ref: ClassRef): Promise<LogEntry[] | null> {
  const { data, error } = await client.rpc("attendance_log", {
    p_group_id: ref.groupId,
    p_class_date: ref.date,
    p_starts_at: ref.startsAt,
  });
  if (error?.code === "42501") return null;
  if (error) throw new Error(`attendance_log: ${error.code}`);
  return logSchema.parse(data);
}

const savedSchema = z.array(
  z.object({
    markId: z.string(),
    outcome: z.enum(["applied", "superseded", "rejected"]),
    reason: z.enum(["not_in_group", "out_of_window"]).nullable(),
    status,
    ...markFields,
  }),
);

/** Errors of save_attendance that will not go away by trying again. */
const FINAL_ERRORS: Record<string, RejectReason> = {
  "42501": "forbidden",
  P0002: "no_class",
  "23514": "out_of_window",
};

type WireMark = SyncRequest["marks"][number];

async function saveClass(client: Client, ref: ClassRef, marks: readonly WireMark[], sentAt: string): Promise<MarkResult[]> {
  const { data, error } = await client.rpc("save_attendance", {
    p_group_id: ref.groupId,
    p_class_date: ref.date,
    p_starts_at: ref.startsAt,
    p_marks: marks.map((mark) => ({
      id: mark.id,
      athlete_id: mark.athleteId,
      status: mark.status,
      marked_at: mark.markedAt,
    })),
    p_sent_at: sentAt,
  });
  if (error) {
    const reason = FINAL_ERRORS[error.code];
    if (!reason) console.error(`save_attendance: ${error.code}`);
    return marks.map(({ id }) => (reason ? { id, outcome: "rejected", reason } : { id, outcome: "retry" }));
  }
  return savedSchema.parse(data).map((row): MarkResult => {
    if (row.outcome === "rejected" || !row.status || !row.markedAt) {
      return { id: row.markId, outcome: "rejected", reason: row.reason ?? "no_class" };
    }
    return {
      id: row.markId,
      outcome: row.outcome,
      final: { status: row.status, markedAt: row.markedAt, markedBy: row.markedBy },
    };
  });
}

/** Saves the marks of a device, class by class: a class that fails does not stop the others. */
export async function saveMarks(client: Client, userId: string, { marks, sentAt }: SyncRequest): Promise<MarkResult[]> {
  const results: MarkResult[] = [];
  const classes = new Map<string, WireMark[]>();
  for (const mark of marks) {
    if (mark.userId !== userId) {
      results.push({ id: mark.id, outcome: "other_user" });
      continue;
    }
    const key = classKey(mark);
    classes.set(key, [...(classes.get(key) ?? []), mark]);
  }
  for (const group of classes.values()) results.push(...(await saveClass(client, group[0], group, sentAt)));
  return results;
}
