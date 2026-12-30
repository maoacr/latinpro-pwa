import type { Metadata } from "next";
import { Suspense } from "react";

import { AthleteClasses } from "@/components/schedule/athlete-classes";
import { bogotaDate, mondayOf } from "@/lib/attendance/dates";
import { listAthleteGroups } from "@/lib/groups/groups";
import { loadGroupChanges } from "@/lib/hours/data";
import { listRange } from "@/lib/personalized/classes";
import { loadPersonalizedClasses, loadPersonalizedSummary } from "@/lib/personalized/data";
import { athleteSession } from "@/lib/plans/session";

export const metadata: Metadata = {
  title: "Mis clases",
  robots: { index: false },
};

async function Classes() {
  const session = await athleteSession({ redirectAway: true });
  if (!session) return null;
  const { supabase, userId } = session;
  const today = bogotaDate(new Date());
  const [groups, changes, personalized, summary] = await Promise.all([
    listAthleteGroups(supabase, userId),
    loadGroupChanges(supabase, mondayOf(today)),
    loadPersonalizedClasses(supabase, { from: today, to: listRange(today).to }),
    loadPersonalizedSummary(supabase),
  ]);
  return (
    <AthleteClasses
      groups={groups}
      changes={changes}
      personalized={personalized}
      toBook={summary.available + summary.availableNext}
      today={today}
    />
  );
}

/** Athlete "Mis clases" ("Deportista · … · mis clases"): the classes of her groups, what changed and her personalized ones. */
export default function ClassesPage() {
  return (
    <Suspense fallback={null}>
      <Classes />
    </Suspense>
  );
}
