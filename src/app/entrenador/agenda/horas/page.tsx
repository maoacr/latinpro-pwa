import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { ListLoading } from "@/components/loading/screens";
import { CoachHours } from "@/components/schedule/coach-hours";
import { bogotaDate } from "@/lib/attendance/dates";
import { roleData } from "@/lib/auth/role-session";
import { loadCoachWeek, loadExceptions } from "@/lib/hours/data";

export const metadata: Metadata = {
  title: "Mis horas",
  robots: { index: false },
};

async function MyHours() {
  await io();
  const today = bogotaDate(new Date());
  const [week, exceptions, academy] = await roleData("coach", ({ supabase, userId }) =>
    Promise.all([
      loadCoachWeek(supabase, userId),
      loadExceptions(supabase, userId, today),
      loadExceptions(supabase, null, today),
    ]),
  );
  return <CoachHours week={week} exceptions={exceptions} academy={academy} />;
}

/** Coach "Mis horas" (ADR-0038): the hours of the academy or the ones the admin gave her, read-only and with her own client (RLS). */
export default function MyHoursPage() {
  return (
    <Suspense fallback={<ListLoading lead />}>
      <MyHours />
    </Suspense>
  );
}
