import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { GroupSchedule } from "@/components/admin/groups/group-schedule";
import { bogotaDate } from "@/lib/attendance/dates";
import { listSchedule } from "@/lib/groups/groups";
import { DAY_PARAM, parseDay } from "@/lib/groups/schema";
import { bogotaWeekday } from "@/lib/groups/week";
import { loadGroupChanges } from "@/lib/hours/data";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Grupos y horarios",
  robots: { index: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function ScheduleSection({ searchParams }: { searchParams: SearchParams }) {
  // The clock (today's weekday, and Supabase Auth) stays out of every prerender.
  await io();
  const day = parseDay((await searchParams)[DAY_PARAM], bogotaWeekday(new Date()));
  const supabase = await createClient();
  const [groups, changes] = await Promise.all([
    listSchedule(supabase),
    loadGroupChanges(supabase, bogotaDate(new Date())),
  ]);
  const pendingMakeups = changes.filter(({ makeup, makeupDate }) => makeup && makeupDate === null).length;
  return <GroupSchedule groups={groups} day={day} pendingMakeups={pendingMakeups} />;
}

/**
 * Admin "Grupos y horarios" ("Admin · … · horarios"), read on the server with the
 * signed-in admin's client (RLS). It opens on today; `?dia=1..7` picks another day.
 * "Cargando" and "error carga" are the designed states shared with the athlete list.
 */
export default function SchedulesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <ScheduleSection searchParams={searchParams} />
    </Suspense>
  );
}
