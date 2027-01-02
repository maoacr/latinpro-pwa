import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { ATTENDANCE_STATUSES, type AttendanceStatus } from "@/lib/attendance/classes";
import { UUID } from "@/lib/athletes/schema";
import type { Database } from "@/lib/supabase/database.types";

import type { BookingCalendar, ClassCoach } from "./calendar";
import type {
  AthleteWithCredits,
  BookingResult,
  ChosenHour,
  PersonalizedClass,
  PersonalizedSummary,
  WithoutCoach,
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
  coachId: z.string().nullable(),
  coachName: z.string().nullable(),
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

const calendarSchema = z.object({
  classMinutes: z.number(),
  noticeHours: z.number(),
  maxPerHour: z.number(),
  months: z.array(z.object({ month: z.string(), available: z.number() })),
  bookable: z.number(),
  days: z.array(
    z.object({
      date: z.string(),
      hours: z.array(
        z.object({
          startsAt: z.string(),
          state: z.enum(["free", "full", "hers", "current"]),
          booked: z.number().optional(),
        }),
      ),
    }),
  ),
  groups: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      discipline: z.string(),
      hasLevels: z.boolean(),
      levels: z.array(z.number()),
      recreational: z.boolean(),
    }),
  ),
  groupClasses: z.array(z.object({ groupId: z.string(), date: z.string(), startsAt: z.string(), endsAt: z.string() })),
});

const coachesSchema = z.array(
  z.object({
    id: z.string(),
    name: z.string(),
    works: z.boolean(),
    busy: z.boolean(),
    groupClasses: z.array(z.object({ name: z.string(), startsAt: z.string(), endsAt: z.string() })),
  }),
);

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

/** The hours of the academy for an athlete; `classId`, to move one of her classes. */
export async function loadBookingCalendar(
  client: Client,
  { athleteId, classId }: { athleteId?: string; classId?: string } = {},
): Promise<BookingCalendar> {
  const { data, error } = await client.rpc("bookable_calendar", { p_athlete_id: athleteId, p_class_id: classId });
  if (error) throw new Error(`bookable_calendar: ${error.code}`);
  return calendarSchema.parse(data);
}

/** Who can give a class and what each one has then: only for an admin. */
export async function loadClassCoaches(client: Client, classId: string): Promise<ClassCoach[]> {
  if (!UUID.test(classId)) return [];
  const { data, error } = await client.rpc("class_coaches", { p_class_id: classId });
  if (error) throw new Error(`class_coaches: ${error.code}`);
  return coachesSchema.parse(data);
}

/** Coming classes that wait for a coach, and when the first one is: only for an admin. */
export async function loadClassesWithoutCoach(client: Client, today: string): Promise<WithoutCoach> {
  const { data, count, error } = await client
    .from("personalized_classes")
    .select("class_date", { count: "exact" })
    .eq("status", "scheduled")
    .is("coach_id", null)
    .is("attendance", null)
    .gte("class_date", today)
    .order("class_date", { ascending: true })
    .limit(1);
  if (error) throw new Error(`personalized_classes: ${error.code}`);
  return { count: count ?? 0, first: data[0]?.class_date ?? null };
}

/** As the database when the setting is missing. */
const NOTICE_HOURS = 24;
const MAX_PER_HOUR = 3;

async function loadWholeNumber(client: Client, key: string, missing: number): Promise<number> {
  const { data, error } = await client.from("settings").select("value").eq("key", key).maybeSingle();
  if (error) throw new Error(`settings: ${error.code}`);
  const value = Number(data?.value ?? NaN);
  return Number.isInteger(value) && value >= 0 ? value : missing;
}

/** Hours of notice to book, and to change what is booked from now on. */
export const loadNoticeHours = (client: Client) => loadWholeNumber(client, "personalized_notice_hours", NOTICE_HOURS);

/** Personalized classes the academy gives at the same hour (L109). */
export const loadMaxPerHour = (client: Client) => loadWholeNumber(client, "personalized_max_per_hour", MAX_PER_HOUR);

export async function listAthletesWithCredits(client: Client): Promise<AthleteWithCredits[]> {
  const { data, error } = await client.rpc("athletes_with_personalized_credits");
  if (error) throw new Error(`athletes_with_personalized_credits: ${error.code}`);
  return creditsSchema.parse(data);
}

const answerSchema = z.object({
  status: z.enum([
    "saved",
    "unavailable",
    "full",
    "too_late",
    "no_credits",
    "cancelled",
    "marked",
    "out_of_window",
    "changed",
    "coach_busy",
    "coach_unavailable",
  ]),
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
    "book_personalized_hour",
    await client.rpc("book_personalized_hour", {
      p_date: pick.date,
      p_starts_at: pick.startsAt,
      p_athlete_id: athleteId,
      p_over_limit: pick.overLimit,
    }),
  );
}

export async function moveClass(client: Client, id: string, pick: ChosenHour): Promise<BookingResult> {
  return toResult(
    "move_personalized_hour",
    await client.rpc("move_personalized_hour", {
      p_class_id: id,
      p_date: pick.date,
      p_starts_at: pick.startsAt,
      p_over_limit: pick.overLimit,
    }),
  );
}

/** Null takes the coach out. `was`: the one the admin saw. */
export async function assignCoach(client: Client, id: string, coachId: string | null, was: string | null): Promise<BookingResult> {
  return toResult(
    "assign_personalized_coach",
    await client.rpc("assign_personalized_coach", {
      p_class_id: id,
      // The generated types do not know that both can be null.
      p_coach_id: coachId as string,
      p_was: was as string,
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
