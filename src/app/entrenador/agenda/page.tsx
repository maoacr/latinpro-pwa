import type { Metadata } from "next";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { CoachAgenda } from "@/components/schedule/coach-agenda";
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
  const day = parseDay((await searchParams)[DAY_PARAM], bogotaWeekday(new Date()));
  return <CoachAgenda groups={await listSchedule(session.supabase, { coachId: session.userId })} day={day} />;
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
