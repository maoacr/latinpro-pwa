import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { CoachHome } from "@/components/home/coach-home";
import { loadBoard, loadCoachDays } from "@/lib/attendance/data";
import { addDays, bogotaDate } from "@/lib/attendance/dates";
import { getCurrentAccount } from "@/lib/auth/current-account";
import { roleSession } from "@/lib/auth/role-session";
import { loadGroupChanges } from "@/lib/hours/data";
import { comingChanges } from "@/lib/hours/hours";
import { coachCancellations, listRange } from "@/lib/personalized/classes";
import { loadPersonalizedClasses } from "@/lib/personalized/data";

async function Home() {
  const session = await roleSession("coach", { redirectAway: true });
  if (!session) return null;
  const today = bogotaDate(new Date());
  const { supabase } = session;
  const coachDays = await loadCoachDays(supabase);
  const [account, classes, personalized, changes] = await Promise.all([
    getCurrentAccount(),
    loadBoard(supabase, { from: today, to: today }),
    loadPersonalizedClasses(supabase, { from: addDays(today, 1 - coachDays), to: listRange(today).to }),
    loadGroupChanges(supabase, today),
  ]);
  return (
    <CoachHome
      firstName={account?.first_name ?? ""}
      classes={classes}
      personalized={personalized.filter(
        ({ status, date, attendance }) =>
          status === "scheduled" && (date === today || (date < today && attendance === null)),
      )}
      changes={comingChanges(changes, today)}
      cancelled={coachCancellations(personalized, today)}
      today={today}
    />
  );
}

/** Coach "Inicio" ("Entrenador · movil|tablet|escritorio · inicio [vacio]"): her classes of today. */
export default function CoachHomePage() {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <Home />
    </Suspense>
  );
}
