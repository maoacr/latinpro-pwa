import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { ListLoading } from "@/components/loading/screens";
import { OfflinePage } from "@/components/offline/offline-page";
import { bogotaDate } from "@/lib/attendance/dates";
import { roleData } from "@/lib/auth/role-session";
import { loadKeptClasses } from "@/lib/offline/data";
import { lastKeptDay } from "@/lib/offline/summary";

export const metadata: Metadata = {
  title: "Sin conexión",
  robots: { index: false },
};

async function Copy() {
  await io();
  const now = new Date();
  const classes = await roleData("coach", ({ supabase, userId }) => loadKeptClasses(supabase, { role: "coach", userId }, now));
  return (
    <OfflinePage
      role="coach"
      renderedAt={now.toISOString()}
      classes={classes}
      until={lastKeptDay(bogotaDate(now))}
    />
  );
}

/** What the coach's device keeps: her agenda. public/sw.js opens it without signal. */
export default function CoachOfflinePage() {
  return (
    <Suspense fallback={<ListLoading lead />}>
      <Copy />
    </Suspense>
  );
}
