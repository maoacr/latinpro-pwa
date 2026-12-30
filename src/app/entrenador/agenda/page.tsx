import type { Metadata } from "next";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { CoachAgenda } from "@/components/schedule/coach-agenda";
import { bogotaDate } from "@/lib/attendance/dates";
import { roleSession } from "@/lib/auth/role-session";
import { listSchedule } from "@/lib/groups/groups";
import { DAY_PARAM, parseDay } from "@/lib/groups/schema";
import { bogotaWeekday } from "@/lib/groups/week";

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
  const groups = await listSchedule(session.supabase, { coachId: session.userId });
  return <CoachAgenda groups={groups} day={day} today={bogotaDate(now)} />;
}

/**
 * Coach "Agenda" ("Entrenador · … · agenda"): her own groups, read with her client (RLS).
 * It opens on today; `?dia=1..7` picks another day.
 */
export default function AgendaPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <Agenda searchParams={searchParams} />
    </Suspense>
  );
}
