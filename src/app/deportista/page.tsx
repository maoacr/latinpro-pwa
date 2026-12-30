import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { AthleteHome } from "@/components/home/athlete-home";
import { loadAthleteHome } from "@/lib/home/athlete-data";
import { athleteSession } from "@/lib/plans/session";

async function Home() {
  const session = await athleteSession({ redirectAway: true });
  if (!session) return null;
  const now = new Date();
  return <AthleteHome data={await loadAthleteHome(session.supabase, session.userId, now)} now={now} />;
}

/** Athlete "Inicio" ("Deportista · movil|tablet|escritorio · inicio [vacio]"). */
export default function AthleteHomePage() {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <Home />
    </Suspense>
  );
}
