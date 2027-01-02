import type { NextRequest } from "next/server";
import { z } from "zod";

import { loadLog, saveMarks } from "@/lib/attendance/data";
import { type Mark, type MarkResult, looseSyncRequestSchema, markSchema } from "@/lib/attendance/marks";
import { createClient } from "@/lib/supabase/server";

/*
 * Attendance of a device (ADR-0027). A route and not a server action: a page kept for
 * days without signal must still be able to send its marks after a deployment.
 *
 * It answers 401 without a session instead of redirecting. Who may mark what is decided by
 * save_attendance() and attendance_log().
 */

const NO_STORE = { "Cache-Control": "no-store" };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: NO_STORE });
const empty = (status: number) => new Response(null, { status, headers: NO_STORE });

async function signedIn() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ? { supabase, userId: user.id } : null;
}

function failed(error: unknown) {
  console.error(`attendance route: ${error instanceof Error ? error.message : "unknown error"}`);
  return empty(500);
}

const idSchema = z.object({ id: z.uuid() });

/** The marks this version reads, and the others: those stay on the device that sent them. */
function readMarks(sent: readonly unknown[]): { marks: Mark[]; unread: MarkResult[] } {
  const marks: Mark[] = [];
  const unread: MarkResult[] = [];
  for (const item of sent) {
    const mark = markSchema.safeParse(item);
    const named = idSchema.safeParse(item);
    if (mark.success) marks.push(mark.data);
    else if (named.success) unread.push({ id: named.data.id, outcome: "retry" });
  }
  return { marks, unread };
}

/** Saves the marks and answers what happened with each one. Safe to repeat. */
export async function POST(request: NextRequest) {
  // Another site cannot send JSON with the session of the user without asking first (CORS).
  if (!request.headers.get("content-type")?.startsWith("application/json")) return empty(415);
  try {
    const parsed = looseSyncRequestSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return empty(400);
    const { marks, unread } = readMarks(parsed.data.marks);
    if (!marks.length && !unread.length) return empty(400);
    const session = await signedIn();
    if (!session) return empty(401);
    const { sentAt } = parsed.data;
    const saved = marks.length ? await saveMarks(session.supabase, session.userId, { sentAt, marks }) : [];
    return json({ results: [...saved, ...unread] });
  } catch (error) {
    return failed(error);
  }
}

const classSchema = z.object({
  groupId: z.uuid(),
  date: z.iso.date(),
  startsAt: z.string().regex(/^\d{2}:\d{2}$/),
});

/** Changes of a class, for an admin: `?groupId=…&date=…&startsAt=…`. */
export async function GET(request: NextRequest) {
  try {
    const parsed = classSchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
    if (!parsed.success) return empty(400);
    const session = await signedIn();
    if (!session) return empty(401);
    const entries = await loadLog(session.supabase, parsed.data);
    return entries ? json({ entries }) : empty(403);
  } catch (error) {
    return failed(error);
  }
}
