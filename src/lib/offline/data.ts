import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { bogotaDate, mondayOf } from "@/lib/attendance/dates";
import type { AppRole } from "@/lib/auth/roles";
import { type Group, listAthleteGroups, listSchedule } from "@/lib/groups/groups";
import { loadClassUsage } from "@/lib/home/athlete-data";
import { loadExceptions, loadGroupChanges } from "@/lib/hours/data";
import { bogotaMonth } from "@/lib/payments/month";
import { loadPersonalizedClasses } from "@/lib/personalized/data";
import { loadMyPlan } from "@/lib/plans/data";
import type { Database } from "@/lib/supabase/database.types";

import { type KeptClass, keptClasses, lastKeptDay } from "./summary";

/*
 * Reads of "Sin conexión" with the client of who is signed in (RLS): the same ones as "Mis
 * clases", "Agenda" and "Horarios". Errors carry only table or function names and codes.
 */

type Client = SupabaseClient<Database>;
type Reader = { role: AppRole; userId: string };

function loadGroups(client: Client, { role, userId }: Reader): Promise<Group[]> {
  if (role === "athlete") return listAthleteGroups(client, userId);
  return listSchedule(client, role === "coach" ? { coachId: userId } : {});
}

export async function loadKeptClasses(client: Client, reader: Reader, now: Date): Promise<KeptClass[]> {
  const today = bogotaDate(now);
  const monday = mondayOf(today);
  const [groups, changes, exceptions, personalized] = await Promise.all([
    loadGroups(client, reader),
    loadGroupChanges(client, monday),
    loadExceptions(client, null, monday),
    loadPersonalizedClasses(client, { from: today, to: lastKeptDay(today) }),
  ]);
  return keptClasses({ groups, changes, exceptions, personalized }, reader.role, today);
}

/** Her plan as "Inicio" tells it: the package and the classes taken, without amounts. */
export async function loadKeptPlan(client: Client, userId: string, now: Date) {
  const month = bogotaMonth(now);
  const [plan, usage] = await Promise.all([loadMyPlan(client, userId, now), loadClassUsage(client, month)]);
  const hasPlan = plan.current !== null || plan.scheduled !== null || plan.monthClasses !== null;
  return hasPlan ? { month, plan, usage } : null;
}
