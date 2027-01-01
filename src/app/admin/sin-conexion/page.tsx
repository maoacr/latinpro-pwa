import type { Metadata } from "next";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { OfflinePage } from "@/components/offline/offline-page";
import { bogotaDate } from "@/lib/attendance/dates";
import { roleSession } from "@/lib/auth/role-session";
import { loadKeptClasses } from "@/lib/offline/data";
import { lastKeptDay } from "@/lib/offline/summary";

export const metadata: Metadata = {
  title: "Sin conexión",
  robots: { index: false },
};

async function Copy() {
  const session = await roleSession("admin", { redirectAway: true });
  if (!session) return null;
  const now = new Date();
  const classes = await loadKeptClasses(session.supabase, { role: "admin", userId: session.userId }, now);
  return (
    <OfflinePage
      role="admin"
      renderedAt={now.toISOString()}
      classes={classes}
      until={lastKeptDay(bogotaDate(now))}
    />
  );
}

/** What the admin's device keeps: the timetable of the academy. public/sw.js opens it without signal. */
export default function AdminOfflinePage() {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <Copy />
    </Suspense>
  );
}
