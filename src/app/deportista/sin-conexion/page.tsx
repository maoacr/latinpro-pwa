import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { PlanCard } from "@/components/home/athlete-home";
import { ListLoading } from "@/components/loading/screens";
import { OfflinePage } from "@/components/offline/offline-page";
import { bogotaDate } from "@/lib/attendance/dates";
import { loadKeptClasses, loadKeptPlan } from "@/lib/offline/data";
import { lastKeptDay } from "@/lib/offline/summary";
import { athleteData } from "@/lib/plans/session";

export const metadata: Metadata = {
  title: "Sin conexión",
  robots: { index: false },
};

async function Copy() {
  await io();
  const now = new Date();
  const [classes, plan] = await athleteData(({ supabase, userId }) =>
    Promise.all([loadKeptClasses(supabase, { role: "athlete", userId }, now), loadKeptPlan(supabase, userId, now)]),
  );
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
    <Suspense fallback={<ListLoading lead />}>
      <Copy />
    </Suspense>
  );
}
