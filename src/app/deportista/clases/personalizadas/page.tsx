import type { Metadata } from "next";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { AthletePersonalized } from "@/components/personalized/athlete-personalized";
import { bogotaDate } from "@/lib/attendance/dates";
import { listRange } from "@/lib/personalized/classes";
import { loadNoticeHours, loadPersonalizedClasses, loadPersonalizedSummary } from "@/lib/personalized/data";
import { athleteSession } from "@/lib/plans/session";

export const metadata: Metadata = {
  title: "Clases personalizadas",
  robots: { index: false },
};

async function Personalized() {
  const session = await athleteSession({ redirectAway: true });
  if (!session) return null;
  const today = bogotaDate(new Date());
  const [summary, classes, noticeHours] = await Promise.all([
    loadPersonalizedSummary(session.supabase),
    loadPersonalizedClasses(session.supabase, listRange(today)),
    loadNoticeHours(session.supabase),
  ]);
  return <AthletePersonalized summary={summary} classes={classes} noticeHours={noticeHours} today={today} />;
}

/** Athlete "Clases personalizadas" ("Deportista · … · creditos"). */
export default function AthletePersonalizedPage() {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <Personalized />
    </Suspense>
  );
}
