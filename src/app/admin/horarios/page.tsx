import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { GroupSchedule } from "@/components/admin/groups/group-schedule";
import { addDays, bogotaDate } from "@/lib/attendance/dates";
import { listSchedule } from "@/lib/groups/groups";
import { DAY_PARAM, parseDay } from "@/lib/groups/schema";
import { loadExceptions, loadGroupChanges } from "@/lib/hours/data";
import { loadPersonalizedClasses } from "@/lib/personalized/data";
import { weekAgenda } from "@/lib/schedule/agenda";
import { WEEK_PARAM, defaultDay, parseWeek } from "@/lib/schedule/week";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Grupos y horarios",
  robots: { index: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function ScheduleSection({ searchParams }: { searchParams: SearchParams }) {
  // The clock (today's weekday, and Supabase Auth) stays out of every prerender.
  await io();
  const params = await searchParams;
  const today = bogotaDate(new Date());
  const monday = parseWeek(params[WEEK_PARAM], today);
  const day = parseDay(params[DAY_PARAM], defaultDay(monday, today));
  const supabase = await createClient();
  const [groups, changes, exceptions, personalized] = await Promise.all([
    listSchedule(supabase),
    loadGroupChanges(supabase, monday),
    loadExceptions(supabase, null, monday),
    loadPersonalizedClasses(supabase, { from: monday, to: addDays(monday, 6) }),
  ]);
  const pendingMakeups = changes.filter(({ makeup, makeupDate }) => makeup && makeupDate === null).length;
  return (
    <GroupSchedule
      groups={groups}
      days={weekAgenda({ groups, changes, exceptions, personalized }, { monday, today })}
      day={day}
      monday={monday}
      today={today}
      pendingMakeups={pendingMakeups}
    />
  );
}

/**
 * Admin "Grupos y horarios" ("Admin · … · horarios"), read on the server with the
 * signed-in admin's client (RLS). It opens on today; `?semana=YYYY-MM-DD` picks another week
 * and `?dia=1..7` another day.
 * "Cargando" and "error carga" are the designed states shared with the athlete list.
 */
export default function SchedulesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <ScheduleSection searchParams={searchParams} />
    </Suspense>
  );
}
