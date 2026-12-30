import type { Metadata } from "next";
import { Suspense } from "react";

import { AthleteClasses } from "@/components/schedule/athlete-classes";
import { listAthleteGroups } from "@/lib/groups/groups";
import { athleteSession } from "@/lib/plans/session";

export const metadata: Metadata = {
  title: "Mis clases",
  robots: { index: false },
};

async function Classes() {
  const session = await athleteSession({ redirectAway: true });
  if (!session) return null;
  return <AthleteClasses groups={await listAthleteGroups(session.supabase, session.userId)} />;
}

/** Athlete "Mis clases" ("Deportista · … · mis clases"): the classes of the groups she is in today. */
export default function ClassesPage() {
  return (
    <Suspense fallback={null}>
      <Classes />
    </Suspense>
  );
}
