import type { Metadata } from "next";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { CoachAgenda } from "@/components/schedule/coach-agenda";
import { bogotaDate, mondayOf } from "@/lib/attendance/dates";
import { roleSession } from "@/lib/auth/role-session";
import { listSchedule } from "@/lib/groups/groups";
import { DAY_PARAM, parseDay } from "@/lib/groups/schema";
import { bogotaWeekday } from "@/lib/groups/week";
import { loadExceptions, loadGroupChanges } from "@/lib/hours/data";
import { listRange } from "@/lib/personalized/classes";
import { loadPersonalizedClasses } from "@/lib/personalized/data";
import { weekAgenda } from "@/lib/schedule/agenda";

export const metadata: Metadata = {
  title: "Agenda",
  robots: { index: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function Agenda({ searchParams }: { searchParams: SearchParams }) {
  const session = await roleSession("coach", { redirectAway: true });
  if (!session) return null;
  const now = new Date();
  const day = parseDay((await searchParams)[DAY_PARAM], bogotaWeekday(now));
  const today = bogotaDate(now);
  const monday = mondayOf(today);
  const [groups, personalized, changes, exceptions] = await Promise.all([
    listSchedule(session.supabase, { coachId: session.userId }),
    loadPersonalizedClasses(session.supabase, { from: monday, to: listRange(today).to }),
    loadGroupChanges(session.supabase, monday),
    loadExceptions(session.supabase, null, monday),
  ]);
  return (
    <CoachAgenda
      days={weekAgenda({ groups, changes, exceptions, personalized }, { monday, today })}
      personalized={personalized}
      changes={changes}
      day={day}
      today={today}
    />
  );
}

/**
 * Coach "Agenda" ("Entrenador · … · agenda"): her own groups, her personalized classes and what changed, read with her client (RLS).
 * It opens on today; `?dia=1..7` picks another day.
 */
export default function AgendaPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <Agenda searchParams={searchParams} />
    </Suspense>
  );
}
