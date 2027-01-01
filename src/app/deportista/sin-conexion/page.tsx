import type { Metadata } from "next";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { PlanCard } from "@/components/home/athlete-home";
import { OfflinePage } from "@/components/offline/offline-page";
import { bogotaDate } from "@/lib/attendance/dates";
import { loadKeptClasses, loadKeptPlan } from "@/lib/offline/data";
import { lastKeptDay } from "@/lib/offline/summary";
import { athleteSession } from "@/lib/plans/session";

export const metadata: Metadata = {
  title: "Sin conexión",
  robots: { index: false },
};

async function Copy() {
  const session = await athleteSession({ redirectAway: true });
  if (!session) return null;
  const { supabase, userId } = session;
  const now = new Date();
  const [classes, plan] = await Promise.all([
    loadKeptClasses(supabase, { role: "athlete", userId }, now),
    loadKeptPlan(supabase, userId, now),
  ]);
  return (
    <OfflinePage
      role="athlete"
      renderedAt={now.toISOString()}
      classes={classes}
      until={lastKeptDay(bogotaDate(now))}
      plan={plan ? <PlanCard {...plan} /> : null}
    />
  );
}

/** What the athlete's device keeps: her classes and her plan. public/sw.js opens it without signal. */
export default function AthleteOfflinePage() {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <Copy />
    </Suspense>
  );
}
