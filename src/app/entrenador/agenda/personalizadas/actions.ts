"use server";

import type { AttendanceStatus } from "@/lib/attendance/classes";
import { changeClass } from "@/lib/personalized/change";
import type { BookingResult } from "@/lib/personalized/classes";
import { markClass } from "@/lib/personalized/data";
import { markSchema } from "@/lib/personalized/schema";

/** A coach marks one of her personalized classes, within the days she has for it (ADR-0013). */
export async function markMyClassAction(id: string, status: AttendanceStatus): Promise<BookingResult> {
  const parsed = markSchema.safeParse(status);
  if (!parsed.success) return { status: "error" };
  return changeClass("markMyClass", [id], (client) => markClass(client, id, parsed.data));
}
