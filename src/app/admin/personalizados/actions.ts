"use server";

import type { AttendanceStatus } from "@/lib/attendance/classes";
import { changeClass } from "@/lib/personalized/change";
import type { BookingResult, ChosenHour } from "@/lib/personalized/classes";
import { bookClass, cancelClass, markClass, moveClass } from "@/lib/personalized/data";
import { cancelReasonSchema, markSchema, pickSchema } from "@/lib/personalized/schema";

/* Personalized classes changed by an admin, without the notice the athletes have (ADR-0038). */

export async function bookForAthleteAction(athleteId: string, pick: ChosenHour): Promise<BookingResult> {
  const parsed = pickSchema.safeParse(pick);
  if (!parsed.success) return { status: "error" };
  return changeClass("bookForAthlete", [athleteId], (client) => bookClass(client, parsed.data, athleteId));
}

export async function moveClassAction(id: string, pick: ChosenHour): Promise<BookingResult> {
  const parsed = pickSchema.safeParse(pick);
  if (!parsed.success) return { status: "error" };
  return changeClass("moveClass", [id], (client) => moveClass(client, id, parsed.data));
}

export async function cancelClassAction(id: string, reason: string): Promise<BookingResult> {
  const parsed = cancelReasonSchema.safeParse(reason);
  if (!parsed.success) return { status: "error" };
  return changeClass("cancelClass", [id], (client) => cancelClass(client, id, parsed.data));
}

export async function markClassAction(id: string, status: AttendanceStatus): Promise<BookingResult> {
  const parsed = markSchema.safeParse(status);
  if (!parsed.success) return { status: "error" };
  return changeClass("markClass", [id], (client) => markClass(client, id, parsed.data));
}
