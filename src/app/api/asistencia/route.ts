import type { NextRequest } from "next/server";
import { z } from "zod";

import { loadLog, saveMarks } from "@/lib/attendance/data";
import { syncRequestSchema } from "@/lib/attendance/marks";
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

/** Saves the marks and answers what happened with each one. Safe to repeat. */
export async function POST(request: NextRequest) {
  // Another site cannot send JSON with the session of the user without asking first (CORS).
  if (!request.headers.get("content-type")?.startsWith("application/json")) return empty(415);
  try {
    const parsed = syncRequestSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return empty(400);
    const session = await signedIn();
    if (!session) return empty(401);
    return json({ results: await saveMarks(session.supabase, session.userId, parsed.data) });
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
