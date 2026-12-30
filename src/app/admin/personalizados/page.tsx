import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { AdminClasses, PAST_VIEW, VIEW_PARAM } from "@/components/personalized/admin-classes";
import { bogotaDate } from "@/lib/attendance/dates";
import { listRange } from "@/lib/personalized/classes";
import { listAthletesWithCredits, loadPersonalizedClasses } from "@/lib/personalized/data";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Clases personalizadas",
  robots: { index: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function Classes({ searchParams }: { searchParams: SearchParams }) {
  await io();
  const isPast = (await searchParams)[VIEW_PARAM] === PAST_VIEW;
  const today = bogotaDate(new Date());
  const supabase = await createClient();
  const [classes, athletes] = await Promise.all([
    loadPersonalizedClasses(supabase, listRange(today)),
    isPast ? [] : listAthletesWithCredits(supabase),
  ]);
  return <AdminClasses classes={classes} athletes={athletes} isPast={isPast} today={today} />;
}

/** Admin "Personalizados" (ADR-0013, ADR-0038); `?ver=anteriores` shows the ones that passed. */
export default function PersonalizedClassesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <Classes searchParams={searchParams} />
    </Suspense>
  );
}
