import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { SummaryLoading } from "@/components/loading/screens";
import { AthletePersonalized } from "@/components/personalized/athlete-personalized";
import { bogotaDate } from "@/lib/attendance/dates";
import { listRange } from "@/lib/personalized/classes";
import { loadNoticeHours, loadPersonalizedClasses, loadPersonalizedSummary } from "@/lib/personalized/data";
import { athleteData } from "@/lib/plans/session";

export const metadata: Metadata = {
  title: "Clases personalizadas",
  robots: { index: false },
};

async function Personalized() {
  await io();
  const today = bogotaDate(new Date());
  const [summary, classes, noticeHours] = await athleteData(({ supabase }) =>
    Promise.all([
      loadPersonalizedSummary(supabase),
      loadPersonalizedClasses(supabase, listRange(today)),
      loadNoticeHours(supabase),
    ]),
  );
  return <AthletePersonalized summary={summary} classes={classes} noticeHours={noticeHours} today={today} />;
}

/** Athlete "Clases personalizadas" ("Deportista · … · creditos"). */
export default function AthletePersonalizedPage() {
  return (
    <Suspense fallback={<SummaryLoading />}>
      <Personalized />
    </Suspense>
  );
}
