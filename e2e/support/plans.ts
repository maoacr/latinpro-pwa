import { randomInt } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";

import { enrollAthlete } from "./athletes";
import { type TestAccount, createAccount } from "./local-supabase";

/*
 * Helpers of the athlete plan E2E suite (S2) on the LOCAL Supabase stack (see
 * local-supabase.ts). Packages get a random size so they never collide with the active
 * catalog uniqueness rule (packages_active_catalog_unique) or other specs.
 */

export type TestPackage = { id: string; name: string; priceCop: number; classesPerMonth: number };

/** Active "Gimnasia artística" package (service role). */
export async function createPackage(
  client: SupabaseClient,
  spec: { modality: "competitive" | "recreational"; level: number | null; priceCop: number },
): Promise<TestPackage> {
  const discipline = await client.from("disciplines").select("id").eq("name", "Gimnasia artística").single();
  if (discipline.error) throw new Error(`disciplines: ${discipline.error.message}`);
  const classes = randomInt(100, 1000);
  const name = `Paquete E2E de ${classes} clases`;
  const { data, error } = await client
    .from("packages")
    .insert({
      discipline_id: discipline.data.id,
      modality: spec.modality,
      level: spec.level,
      name,
      classes_per_month: classes,
      price_cop: spec.priceCop,
    })
    .select("id")
    .single();
  if (error) throw new Error(`packages: ${error.message}`);
  return { id: data.id as string, name, priceCop: spec.priceCop, classesPerMonth: classes };
}

/** Deletes test packages (run after their athletes, whose selections reference them). */
export async function deletePackages(client: SupabaseClient, packages: readonly TestPackage[]) {
  if (!packages.length) return;
  const { error } = await client
    .from("packages")
    .delete()
    .in(
      "id",
      packages.map((pkg) => pkg.id),
    );
  if (error) throw new Error(`packages: ${error.message}`);
}

/** Athlete with consents and personal data done, enrolled, and without a plan yet. */
export async function createAthleteWithoutPlan(
  client: SupabaseClient,
  spec: { username: string; level: number },
): Promise<TestAccount> {
  const account = await createAccount(client, { username: spec.username, role: "athlete" });
  await enrollAthlete(client, account.id, { modality: "competitive", level: spec.level });
  return account;
}

/** Plan selection written directly (service role), as choose_plan would. */
export async function setPlan(
  client: SupabaseClient,
  athleteId: string,
  plan: { packageId: string; personalizedQty: number; effectiveMonth: string },
) {
  const { error } = await client.from("plan_selections").insert({
    athlete_id: athleteId,
    package_id: plan.packageId,
    personalized_qty: plan.personalizedQty,
    effective_month: plan.effectiveMonth,
  });
  if (error) throw new Error(`plan_selections: ${error.message}`);
}

export type StoredSelection = { package_id: string; personalized_qty: number; effective_month: string };

export async function selectionsOf(client: SupabaseClient, athleteId: string): Promise<StoredSelection[]> {
  const { data, error } = await client
    .from("plan_selections")
    .select("package_id, personalized_qty, effective_month")
    .eq("athlete_id", athleteId)
    .order("effective_month");
  if (error) throw new Error(`plan_selections: ${error.message}`);
  return (data ?? []) as StoredSelection[];
}

export async function chargeOf(client: SupabaseClient, athleteId: string, period: string) {
  const { data, error } = await client
    .from("monthly_charges")
    .select("total_cop, package_id, personalized_qty")
    .eq("athlete_id", athleteId)
    .eq("period", period)
    .maybeSingle();
  if (error) throw new Error(`monthly_charges: ${error.message}`);
  return data as { total_cop: number; package_id: string; personalized_qty: number } | null;
}

async function integerSetting(client: SupabaseClient, key: string): Promise<number> {
  const { data, error } = await client.from("settings").select("value").eq("key", key).single();
  if (error) throw new Error(`settings ${key}: ${error.message}`);
  return Number(data.value);
}

/** Personalized price as public.create_plan_charge: exact active tier, else unit x qty. */
export async function personalizedPriceCop(client: SupabaseClient, quantity: number): Promise<number> {
  const unit = await integerSetting(client, "personalized_unit_price_cop");
  const { data, error } = await client
    .from("personalized_tiers")
    .select("price_cop")
    .eq("quantity", quantity)
    .eq("active", true)
    .maybeSingle();
  if (error) throw new Error(`personalized_tiers: ${error.message}`);
  return data ? (data.price_cop as number) : unit * quantity;
}

export async function paymentDueEndDay(client: SupabaseClient): Promise<number> {
  return integerSetting(client, "payment_due_end_day");
}

/** First day of the Bogotá month, `offset` months away, as YYYY-MM-01. */
export function bogotaMonth(offset = 0): string {
  const [year, month] = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
  })
    .format(new Date())
    .split("-")
    .map(Number);
  const index = year * 12 + (month - 1) + offset;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}-01`;
}

export function bogotaDay(): number {
  return Number(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", day: "numeric" }).format(new Date()));
}

/** "febrero" for YYYY-MM-01. */
export function spanishMonth(month: string): string {
  return new Intl.DateTimeFormat("es-CO", { month: "long", timeZone: "UTC" }).format(new Date(`${month}T00:00:00Z`));
}

/** "$245.000 COP", as the plan screens write amounts. */
export function cop(value: number): string {
  const formatted = new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(value);
  return `${formatted.replace(/\s/g, "")} COP`;
}
