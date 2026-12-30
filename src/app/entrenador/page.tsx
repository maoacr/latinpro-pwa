import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { CoachHome } from "@/components/home/coach-home";
import { loadBoard } from "@/lib/attendance/data";
import { bogotaDate } from "@/lib/attendance/dates";
import { getCurrentAccount } from "@/lib/auth/current-account";
import { roleSession } from "@/lib/auth/role-session";

async function Home() {
  const session = await roleSession("coach", { redirectAway: true });
  if (!session) return null;
  const today = bogotaDate(new Date());
  const [account, classes] = await Promise.all([
    getCurrentAccount(),
    loadBoard(session.supabase, { from: today, to: today }),
  ]);
  return <CoachHome firstName={account?.first_name ?? ""} classes={classes} today={today} />;
}

/** Coach "Inicio" ("Entrenador · movil|tablet|escritorio · inicio [vacio]"): her classes of today. */
export default function CoachHomePage() {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <Home />
    </Suspense>
  );
}
