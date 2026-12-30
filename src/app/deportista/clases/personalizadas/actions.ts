"use server";

import { changeClass } from "@/lib/personalized/change";
import type { BookingResult, ChosenHour } from "@/lib/personalized/classes";
import { bookClass, cancelClass, moveClass } from "@/lib/personalized/data";
import { pickSchema } from "@/lib/personalized/schema";

/* What an athlete does with her own personalized classes (ADR-0038): it applies at once. */

export async function bookClassAction(pick: ChosenHour): Promise<BookingResult> {
  const parsed = pickSchema.safeParse(pick);
  if (!parsed.success) return { status: "error" };
  return changeClass("bookClass", [], (client) => bookClass(client, parsed.data));
}

export async function moveMyClassAction(id: string, pick: ChosenHour): Promise<BookingResult> {
  const parsed = pickSchema.safeParse(pick);
  if (!parsed.success) return { status: "error" };
  return changeClass("moveMyClass", [id], (client) => moveClass(client, id, parsed.data));
}

export async function cancelMyClassAction(id: string): Promise<BookingResult> {
  return changeClass("cancelMyClass", [id], (client) => cancelClass(client, id));
}
