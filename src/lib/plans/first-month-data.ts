import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { FirstMonthContext, GroupMembership } from "@/lib/payments/first-month";
import { bogotaMonth } from "@/lib/payments/month";
import type { Database } from "@/lib/supabase/database.types";
import { type GroupLevels, type Modality, admitsLevel } from "@/lib/training/scope";


/*
 * What firstMonthCharge() needs to show an athlete the price of her first month before
 * she chooses (P5 / S5; ADR-0037 L59, L64), read with her own client: RLS returns
 * her memberships, plans and charges, and the groups of her enrollments with their
 * schedule. choose_plan() computes the real charge from the same data.
 */

type Client = SupabaseClient<Database>;

type Scope = { discipline_id: string; modality: Modality; level: number | null };

export type FirstMonthData = {
  memberships: Array<GroupMembership & { group: GroupLevels & { discipline_id: string } }>;
  firstPlan: boolean;
  hasChargeThisMonth: boolean;
  hasAnyCharge: boolean;
  paymentDueEndDay: number | null;
};

export async function loadFirstMonth(client: Client, userId: string, now: Date): Promise<FirstMonthData> {
  const [memberships, selections, charges, dueDay] = await Promise.all([
    client
      .from("athlete_group_memberships")
      .select("from_date, to_date, groups(discipline_id, levels, recreational, schedules(weekday))")
      .eq("athlete_id", userId),
    client.from("plan_selections").select("id", { count: "exact", head: true }).eq("athlete_id", userId),
    client.from("monthly_charges").select("period").eq("athlete_id", userId),
    client.from("settings").select("value").eq("key", "payment_due_end_day").maybeSingle(),
  ]);
  if (memberships.error) throw new Error(`athlete_group_memberships: ${memberships.error.code}`);
  if (selections.error) throw new Error(`plan_selections: ${selections.error.code}`);
  if (charges.error) throw new Error(`monthly_charges: ${charges.error.code}`);
  if (dueDay.error) throw new Error(`settings: ${dueDay.error.code}`);

  return {
    memberships: memberships.data.flatMap(({ from_date, to_date, groups }) =>
      // RLS hides a group that no longer matches her enrollments: it does not count.
      groups
        ? [{ fromDate: from_date, toDate: to_date, weekdays: groups.schedules.map((slot) => slot.weekday), group: groups }]
        : [],
    ),
    firstPlan: selections.count === 0,
    hasChargeThisMonth: charges.data.some(({ period }) => period === bogotaMonth(now)),
    hasAnyCharge: charges.data.length > 0,
    paymentDueEndDay: dueDay.data ? Number(dueDay.data.value) : null,
  };
}

/** The context of one package: only her groups that admit its discipline, modality and level. */
export function firstMonthContext({ memberships, ...rest }: FirstMonthData, scope: Scope): FirstMonthContext {
  return {
    ...rest,
    memberships: memberships.filter(
      ({ group }) => group.discipline_id === scope.discipline_id && admitsLevel(group, scope),
    ),
  };
}
