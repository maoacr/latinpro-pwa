import { io } from "next/cache";
import { Suspense } from "react";

import { CoachHome } from "@/components/home/coach-home";
import { PersonHomeLoading } from "@/components/loading/screens";
import { loadBoard, loadCoachDays } from "@/lib/attendance/data";
import { addDays, bogotaDate } from "@/lib/attendance/dates";
import { getCurrentAccount } from "@/lib/auth/current-account";
import { roleData } from "@/lib/auth/role-session";
import { loadGroupChanges } from "@/lib/hours/data";
import { comingChanges } from "@/lib/hours/hours";
import { coachCancellations, listRange } from "@/lib/personalized/classes";
import { loadPersonalizedClasses } from "@/lib/personalized/data";

async function Home() {
  await io();
  const today = bogotaDate(new Date());
  const [account, classes, personalized, changes] = await roleData("coach", ({ supabase }) =>
    Promise.all([
      getCurrentAccount(),
      loadBoard(supabase, { from: today, to: today }),
      loadCoachDays(supabase).then((coachDays) =>
        loadPersonalizedClasses(supabase, { from: addDays(today, 1 - coachDays), to: listRange(today).to }),
      ),
      loadGroupChanges(supabase, today),
    ]),
  );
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
    <Suspense fallback={<PersonHomeLoading />}>
      <Home />
    </Suspense>
  );
}
