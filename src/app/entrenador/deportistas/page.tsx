import type { Metadata } from "next";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { CoachAthleteList } from "@/components/coach-athletes/athlete-list";
import { bogotaDate } from "@/lib/attendance/dates";
import { roleSession } from "@/lib/auth/role-session";
import { listCoachAthletes } from "@/lib/coach-athletes/data";

export const metadata: Metadata = {
  title: "Deportistas",
  robots: { index: false },
};

async function Athletes() {
  const session = await roleSession("coach", { redirectAway: true });
  if (!session) return null;
  return (
    <CoachAthleteList
      athletes={await listCoachAthletes(session.supabase, session.userId, bogotaDate(new Date()))}
    />
  );
}

/** Coach "Deportistas" ("Entrenador · … · deportistas"): who is in her groups today (ADR-0036). */
export default function CoachAthletesPage() {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <Athletes />
    </Suspense>
  );
}
