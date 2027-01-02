import type { Metadata } from "next";
import { Suspense } from "react";

import { CoachAthleteList } from "@/components/coach-athletes/athlete-list";
import { bogotaDate } from "@/lib/attendance/dates";
import { roleData } from "@/lib/auth/role-session";
import { listCoachAthletes } from "@/lib/coach-athletes/data";

import { CoachAthletesLoading } from "./skeleton";

export const metadata: Metadata = {
  title: "Deportistas",
  robots: { index: false },
};

async function Athletes() {
  const athletes = await roleData("coach", ({ supabase, userId }) =>
    listCoachAthletes(supabase, userId, bogotaDate(new Date())),
  );
  return <CoachAthleteList athletes={athletes} />;
}

/** Coach "Deportistas" ("Entrenador · … · deportistas"): who is in her groups today (ADR-0036). */
export default function CoachAthletesPage() {
  return (
    <Suspense fallback={<CoachAthletesLoading />}>
      <Athletes />
    </Suspense>
  );
}
