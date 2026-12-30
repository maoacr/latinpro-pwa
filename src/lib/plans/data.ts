import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { firstMonthCharge } from "@/lib/payments/first-month";
import { bogotaMonth } from "@/lib/payments/month";
import { planInForce } from "@/lib/payments/plan";
import type { PersonalizedTier } from "@/lib/payments/pricing";
import type { Database } from "@/lib/supabase/database.types";
import type { Modality, TrainingLabelSource } from "@/lib/training/scope";

import { firstMonthContext, loadFirstMonth } from "./first-month-data";

import {
  type PlanChoice,
  type PlanOption,
  type PlanResult,
  monthTotalCop,
} from "./plan-choice";

/*
 * Plan reads and writes of the signed-in athlete (S2), with her own client. RLS does the
 * scoping: packages = active ones of her enrollments' discipline, modality and level
 * (packages_select); tiers = active ones; plan selections and charges = her own rows;
 * settings = public ones (personalized_unit_price_cop). Writes go through
 * choose_plan() and cancel_plan_change(). Errors carry only table names and codes.
 */

type Client = SupabaseClient<Database>;

export type PlanOptions = {
  /** Current month (YYYY-MM-01). */
  month: string;
  packages: PlanOption[];
  unitPriceCop: number;
  tiers: PersonalizedTier[];
};

export async function loadPlanOptions(client: Client, userId: string, now: Date = new Date()): Promise<PlanOptions> {
  const [packages, tiers, unit, firstMonth] = await Promise.all([
    client
      .from("packages")
      .select("id, name, discipline_id, modality, level, price_cop, classes_per_month, disciplines(name, has_levels)")
      .eq("active", true)
      .order("modality", { ascending: true })
      .order("level", { ascending: true, nullsFirst: true })
      .order("classes_per_month", { ascending: true }),
    client.from("personalized_tiers").select("id, quantity, price_cop, active").eq("active", true),
    client.from("settings").select("value").eq("key", "personalized_unit_price_cop").maybeSingle(),
    loadFirstMonth(client, userId, now),
  ]);
  if (packages.error) throw new Error(`packages: ${packages.error.code}`);
  if (tiers.error) throw new Error(`personalized_tiers: ${tiers.error.code}`);
  if (unit.error) throw new Error(`settings: ${unit.error.code}`);
  const unitPriceCop = Number(unit.data?.value);
  if (!Number.isInteger(unitPriceCop) || unitPriceCop < 1) throw new Error("settings: personalized_unit_price_cop");

  return {
    month: bogotaMonth(now),
    packages: packages.data.map((row) => ({
      id: row.id,
      name: row.name,
      discipline: row.disciplines?.name ?? "",
      hasLevels: row.disciplines?.has_levels ?? true,
      modality: row.modality,
      level: row.level,
      priceCop: row.price_cop,
      firstMonth: firstMonthCharge(
        now,
        { priceCop: row.price_cop, classesPerMonth: row.classes_per_month },
        firstMonthContext(firstMonth, row),
      ),
    })),
    unitPriceCop,
    tiers: tiers.data.map((row) => ({
      id: row.id,
      quantity: row.quantity,
      priceCop: row.price_cop,
      active: row.active,
    })),
  };
}

/** A plan as "Mi plan" shows it. */
export type PlanView = PlanChoice & {
  effectiveMonth: string;
  /** Package name; null when her package is no longer visible to her (deactivated). */
  name: string | null;
  /** What the package is for; null without the package. */
  training: TrainingLabelSource | null;
  /** Price of the month with the current prices; null without the package. */
  totalCop: number | null;
};

export type MyPlan = {
  month: string;
  /** Plan in force this month. */
  current: PlanView | null;
  /** Total of this month: her charge when it exists (frozen prices), else the plan's. */
  monthTotalCop: number | null;
  /** Classes of her first-month charge this month; null without one (ADR-0037 L59). */
  monthClasses: number | null;
  /** Selection that applies after this month (a change, or a first plan chosen late). */
  scheduled: PlanView | null;
  options: PlanOptions;
};

type SelectionRow = {
  package_id: string;
  personalized_qty: number;
  effective_month: string;
  packages: {
    name: string;
    modality: Modality;
    level: number | null;
    price_cop: number;
    disciplines: { name: string; has_levels: boolean } | null;
  } | null;
};

export async function loadMyPlan(client: Client, userId: string, now: Date = new Date()): Promise<MyPlan> {
  const month = bogotaMonth(now);
  const [selections, charge, options] = await Promise.all([
    client
      .from("plan_selections")
      .select("package_id, personalized_qty, effective_month, packages(name, modality, level, price_cop, disciplines(name, has_levels))")
      .eq("athlete_id", userId)
      .order("effective_month", { ascending: false }),
    client
      .from("monthly_charges")
      .select("total_cop, package_name, classes_included")
      .eq("athlete_id", userId)
      .eq("period", month)
      .maybeSingle(),
    loadPlanOptions(client, userId, now),
  ]);
  if (selections.error) throw new Error(`plan_selections: ${selections.error.code}`);
  if (charge.error) throw new Error(`monthly_charges: ${charge.error.code}`);

  const rows = (selections.data as unknown as SelectionRow[]).map((row) => ({ ...row, effectiveMonth: row.effective_month }));
  const toView = (row: SelectionRow): PlanView => ({
    packageId: row.package_id,
    personalizedQty: row.personalized_qty,
    effectiveMonth: row.effective_month,
    name: row.packages?.name ?? null,
    training: row.packages && {
      discipline: row.packages.disciplines?.name ?? "",
      hasLevels: row.packages.disciplines?.has_levels ?? true,
      modality: row.packages.modality,
      level: row.packages.level,
    },
    totalCop: monthTotalCop({
      packagePriceCop: row.packages?.price_cop ?? null,
      personalized: row.personalized_qty > 0,
      quantity: row.personalized_qty,
      unitPriceCop: options.unitPriceCop,
      tiers: options.tiers,
    }),
  });

  const inForce = planInForce(rows, month);
  const later = rows.filter((row) => row.effective_month > month).at(-1) ?? null;
  const current = inForce ? toView(inForce) : null;
  if (current && current.name === null && charge.data?.package_name) current.name = charge.data.package_name;

  return {
    month,
    current,
    monthTotalCop: charge.data?.total_cop ?? current?.totalCop ?? null,
    monthClasses: charge.data?.classes_included ?? null,
    scheduled: later ? toView(later) : null,
    options,
  };
}

type RpcError = { code?: string } | null;

function planResult(error: RpcError, action: string): PlanResult {
  if (!error) return { status: "saved" };
  // 23514: the package is not active or not of her enrollments (or a bad quantity).
  if (error.code === "23514") return { status: "unavailable" };
  console.error(`${action}: [${error.code ?? "?"}]`);
  return { status: "error" };
}

/** public.choose_plan: first plan on days 1..payment_due_end_day applies now, else next month. */
export async function choosePlan(client: Client, choice: PlanChoice): Promise<PlanResult> {
  const { error } = await client.rpc("choose_plan", {
    p_package_id: choice.packageId,
    p_personalized_qty: choice.personalizedQty,
  });
  return planResult(error, "choose_plan");
}

/** public.cancel_plan_change: "none" when nothing is scheduled (already cancelled). */
export async function cancelPlanChange(client: Client): Promise<"cancelled" | "none" | "error"> {
  const { error } = await client.rpc("cancel_plan_change");
  if (!error) return "cancelled";
  if (error.code === "P0002") return "none";
  console.error(`cancel_plan_change: [${error.code ?? "?"}]`);
  return "error";
}
