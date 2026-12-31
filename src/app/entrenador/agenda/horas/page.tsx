import type { Metadata } from "next";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { CoachHours } from "@/components/schedule/coach-hours";
import { bogotaDate } from "@/lib/attendance/dates";
import { roleSession } from "@/lib/auth/role-session";
import { loadCoachWeek, loadExceptions } from "@/lib/hours/data";

export const metadata: Metadata = {
  title: "Mis horas",
  robots: { index: false },
};

async function MyHours() {
  const session = await roleSession("coach", { redirectAway: true });
  if (!session) return null;
  const { supabase, userId } = session;
  const today = bogotaDate(new Date());
  const [week, exceptions, academy] = await Promise.all([
    loadCoachWeek(supabase, userId),
    loadExceptions(supabase, userId, today),
    loadExceptions(supabase, null, today),
  ]);
  return <CoachHours week={week} exceptions={exceptions} academy={academy} />;
}

/** Coach "Mis horas" (ADR-0038): the hours of the academy or the ones the admin gave her, read-only and with her own client (RLS). */
export default function MyHoursPage() {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <MyHours />
    </Suspense>
  );
}
