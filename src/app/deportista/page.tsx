import { io } from "next/cache";
import { Suspense } from "react";

import { AthleteHome } from "@/components/home/athlete-home";
import { PersonHomeLoading } from "@/components/loading/screens";
import { loadAthleteHome } from "@/lib/home/athlete-data";
import { athleteData } from "@/lib/plans/session";

async function Home() {
  await io();
  const now = new Date();
  const data = await athleteData(({ supabase, userId }) => loadAthleteHome(supabase, userId, now));
  return <AthleteHome data={data} now={now} />;
}

/** Athlete "Inicio" ("Deportista · movil|tablet|escritorio · inicio [vacio]"). */
export default function AthleteHomePage() {
  return (
    <Suspense fallback={<PersonHomeLoading />}>
      <Home />
    </Suspense>
  );
}
