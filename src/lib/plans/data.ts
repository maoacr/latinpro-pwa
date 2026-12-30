import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { firstMonthCharge } from "@/lib/payments/first-month";
import { bogotaMonth } from "@/lib/payments/month";
import type { PersonalizedTier } from "@/lib/payments/pricing";
import type { Database } from "@/lib/supabase/database.types";
import type { Modality } from "@/lib/training/scope";

import { firstMonthContext, loadFirstMonth } from "./first-month-data";

import type { PlanChoice, PlanOption, PlanResult } from "./plan-choice";
import { type MonthCharge, type PlanSelection, type PlanSummary, summarizePlan } from "./plan-summary";

/*
 * Plan reads and writes of the signed-in athlete (S2), with her own client. RLS does the
 * scoping: packages = active ones of her enrollments' discipline, modality and level
 * (packages_select); tiers = active ones; plan selections and charges = her own rows;
 * settings = public ones (personalized_unit_price_cop). Writes go through
 * choose_plan() and cancel_plan_change(). Errors carry only table names and codes.
 *
 * loadAthletePlan() reads the same plan for the admin's athlete profile.
 */

type Client = SupabaseClient<Database>;

export type PlanOptions = {
  /** Current month (YYYY-MM-01). */
  month: string;
  packages: PlanOption[];
  unitPriceCop: number;
  tiers: PersonalizedTier[];
};

/** Prices of the personalized classes: the unit price and the active tiers. */
async function loadPlanPrices(client: Client): Promise<{ unitPriceCop: number; tiers: PersonalizedTier[] }> {
  const [tiers, unit] = await Promise.all([
    client.from("personalized_tiers").select("id, quantity, price_cop, active").eq("active", true),
    client.from("settings").select("value").eq("key", "personalized_unit_price_cop").maybeSingle(),
  ]);
  if (tiers.error) throw new Error(`personalized_tiers: ${tiers.error.code}`);
  if (unit.error) throw new Error(`settings: ${unit.error.code}`);
  const unitPriceCop = Number(unit.data?.value);
  if (!Number.isInteger(unitPriceCop) || unitPriceCop < 1) throw new Error("settings: personalized_unit_price_cop");
  return {
    unitPriceCop,
    tiers: tiers.data.map((row) => ({
      id: row.id,
      quantity: row.quantity,
      priceCop: row.price_cop,
      active: row.active,
    })),
  };
}

export async function loadPlanOptions(client: Client, userId: string, now: Date = new Date()): Promise<PlanOptions> {
  const [packages, prices, firstMonth] = await Promise.all([
    client
      .from("packages")
      .select("id, name, discipline_id, modality, level, price_cop, classes_per_month, disciplines(name, has_levels)")
      .eq("active", true)
      .order("modality", { ascending: true })
      .order("level", { ascending: true, nullsFirst: true })
      .order("classes_per_month", { ascending: true }),
    loadPlanPrices(client),
    loadFirstMonth(client, userId, now),
  ]);
  if (packages.error) throw new Error(`packages: ${packages.error.code}`);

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
    ...prices,
  };
}

export type MyPlan = PlanSummary & { options: PlanOptions };

type SelectionRow = {
  package_id: string;
  personalized_qty: number;
  effective_month: string;
  packages: {
    name: string;
    active: boolean;
    modality: Modality;
    level: number | null;
    price_cop: number;
    disciplines: { name: string; has_levels: boolean } | null;
  } | null;
};

function toSelection({ package_id, personalized_qty, effective_month, packages: pkg }: SelectionRow): PlanSelection {
  return {
    packageId: package_id,
    personalizedQty: personalized_qty,
    effectiveMonth: effective_month,
    package: pkg && {
      name: pkg.name,
      active: pkg.active,
      priceCop: pkg.price_cop,
      training: {
        discipline: pkg.disciplines?.name ?? "",
        hasLevels: pkg.disciplines?.has_levels ?? true,
        modality: pkg.modality,
        level: pkg.level,
      },
    },
  };
}

/** What an athlete chose and what she was charged in `month`. */
async function loadSelections(
  client: Client,
  athleteId: string,
  month: string,
): Promise<{ selections: PlanSelection[]; charge: MonthCharge | null }> {
  const [selections, charge] = await Promise.all([
    client
      .from("plan_selections")
      .select(
        "package_id, personalized_qty, effective_month, packages(name, active, modality, level, price_cop, disciplines(name, has_levels))",
      )
      .eq("athlete_id", athleteId),
    client
      .from("monthly_charges")
      .select("total_cop, package_name, classes_included")
      .eq("athlete_id", athleteId)
      .eq("period", month)
      .maybeSingle(),
  ]);
  if (selections.error) throw new Error(`plan_selections: ${selections.error.code}`);
  if (charge.error) throw new Error(`monthly_charges: ${charge.error.code}`);
  return {
    selections: (selections.data as unknown as SelectionRow[]).map(toSelection),
    charge: charge.data && {
      totalCop: charge.data.total_cop,
      packageName: charge.data.package_name,
      classesIncluded: charge.data.classes_included,
    },
  };
}

/** The plan of the signed-in athlete, with what she can change it to. */
export async function loadMyPlan(client: Client, userId: string, now: Date = new Date()): Promise<MyPlan> {
  const month = bogotaMonth(now);
  const [chosen, options] = await Promise.all([
    loadSelections(client, userId, month),
    loadPlanOptions(client, userId, now),
  ]);
  return { ...summarizePlan({ month, ...chosen, prices: options }), options };
}

/** The plan of any athlete, to read it: the admin's client sees every selection and package. */
export async function loadAthletePlan(client: Client, athleteId: string, now: Date = new Date()): Promise<PlanSummary> {
  const month = bogotaMonth(now);
  const [chosen, prices] = await Promise.all([loadSelections(client, athleteId, month), loadPlanPrices(client)]);
  return summarizePlan({ month, ...chosen, prices });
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
