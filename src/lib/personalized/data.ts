import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { ATTENDANCE_STATUSES, type AttendanceStatus } from "@/lib/attendance/classes";
import { UUID } from "@/lib/athletes/schema";
import type { Database } from "@/lib/supabase/database.types";

import type {
  AthleteWithCredits,
  BookableHours,
  BookingResult,
  ChosenHour,
  PersonalizedClass,
  PersonalizedSummary,
} from "./classes";

/*
 * Reads and changes of the personalized classes with the client of the signed-in user. The
 * database functions decide who can see and do each thing. Errors carry only function names
 * and codes.
 */

type Client = SupabaseClient<Database>;

export const personalizedClassSchema = z.object({
  id: z.string(),
  athleteId: z.string(),
  athleteName: z.string(),
  coachId: z.string(),
  coachName: z.string(),
  date: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  status: z.enum(["scheduled", "cancelled"]),
  attendance: z.enum(ATTENDANCE_STATUSES).nullable(),
  movedFrom: z.string().nullable(),
  cancelReason: z.string().nullable(),
  cancelledByAthlete: z.boolean(),
  canChange: z.boolean(),
  noticeHours: z.number(),
});

const summarySchema = z.object({
  month: z.string(),
  purchased: z.number(),
  carriedIn: z.number(),
  scheduled: z.number(),
  taken: z.number(),
  missed: z.number(),
  available: z.number(),
  bookable: z.number(),
});

const bookableSchema = z.object({
  classMinutes: z.number(),
  noticeHours: z.number(),
  months: z.array(z.object({ month: z.string(), available: z.number() })),
  bookable: z.number(),
  coaches: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      days: z.array(z.object({ date: z.string(), hours: z.array(z.string()) })),
    }),
  ),
});

const creditsSchema = z.array(z.object({ id: z.string(), name: z.string(), available: z.number() }));

/** Classes between two dates: all for an admin (or of one athlete), her own for the others. */
export async function loadPersonalizedClasses(
  client: Client,
  { from, to, athleteId }: { from: string; to: string; athleteId?: string },
): Promise<PersonalizedClass[]> {
  const { data, error } = await client.rpc("personalized_agenda", { p_from: from, p_to: to, p_athlete_id: athleteId });
  if (error) throw new Error(`personalized_agenda: ${error.code}`);
  return z.array(personalizedClassSchema).parse(data);
}

/** Null when it does not exist or is not hers. */
export async function loadPersonalizedClass(client: Client, id: string): Promise<PersonalizedClass | null> {
  if (!UUID.test(id)) return null;
  const { data, error } = await client.rpc("personalized_class", { p_class_id: id });
  if (error) throw new Error(`personalized_class: ${error.code}`);
  return personalizedClassSchema.nullable().parse(data);
}

export async function loadPersonalizedSummary(client: Client, athleteId?: string): Promise<PersonalizedSummary> {
  const { data, error } = await client.rpc("personalized_summary", { p_athlete_id: athleteId });
  if (error) throw new Error(`personalized_summary: ${error.code}`);
  return summarySchema.parse(data);
}

/** Free hours for an athlete; `classId`, to move one of her classes. */
export async function loadBookableHours(
  client: Client,
  { athleteId, classId }: { athleteId?: string; classId?: string } = {},
): Promise<BookableHours> {
  const { data, error } = await client.rpc("bookable_hours", { p_athlete_id: athleteId, p_class_id: classId });
  if (error) throw new Error(`bookable_hours: ${error.code}`);
  return bookableSchema.parse(data);
}

const NOTICE_HOURS = 24;

/** Hours of notice to book, and to change what is booked from now on (setting personalized_notice_hours). */
export async function loadNoticeHours(client: Client): Promise<number> {
  const { data, error } = await client
    .from("settings")
    .select("value")
    .eq("key", "personalized_notice_hours")
    .maybeSingle();
  if (error) throw new Error(`settings: ${error.code}`);
  const hours = Number(data?.value);
  return Number.isInteger(hours) && hours >= 0 ? hours : NOTICE_HOURS;
}

export async function listAthletesWithCredits(client: Client): Promise<AthleteWithCredits[]> {
  const { data, error } = await client.rpc("athletes_with_personalized_credits");
  if (error) throw new Error(`athletes_with_personalized_credits: ${error.code}`);
  return creditsSchema.parse(data);
}

const answerSchema = z.object({
  status: z.enum(["saved", "unavailable", "too_late", "no_credits", "cancelled", "marked", "out_of_window"]),
  class: personalizedClassSchema.optional(),
});

type Answer = { data: unknown; error: { code: string } | null };

function toResult(name: string, { data, error }: Answer): BookingResult {
  if (error) {
    if (error.code === "42501" || error.code === "P0002") return { status: "forbidden" };
    console.error(`${name}: ${error.code}`);
    return { status: "error" };
  }
  const answer = answerSchema.parse(data);
  return answer.class ? { status: answer.status, classId: answer.class.id } : { status: answer.status };
}

/** `athleteId`: only for an admin, who books for her. */
export async function bookClass(client: Client, pick: ChosenHour, athleteId?: string): Promise<BookingResult> {
  return toResult(
    "book_personalized_class",
    await client.rpc("book_personalized_class", {
      p_coach_id: pick.coachId,
      p_date: pick.date,
      p_starts_at: pick.startsAt,
      p_athlete_id: athleteId,
    }),
  );
}

export async function moveClass(client: Client, id: string, pick: ChosenHour): Promise<BookingResult> {
  return toResult(
    "move_personalized_class",
    await client.rpc("move_personalized_class", {
      p_class_id: id,
      p_coach_id: pick.coachId,
      p_date: pick.date,
      p_starts_at: pick.startsAt,
    }),
  );
}

/** `reason`: required for an admin; the athlete gives none. */
export async function cancelClass(client: Client, id: string, reason?: string): Promise<BookingResult> {
  return toResult(
    "cancel_personalized_class",
    await client.rpc("cancel_personalized_class", { p_class_id: id, p_reason: reason }),
  );
}

export async function markClass(client: Client, id: string, status: AttendanceStatus): Promise<BookingResult> {
  return toResult(
    "mark_personalized_class",
    await client.rpc("mark_personalized_class", { p_class_id: id, p_status: status }),
  );
}
