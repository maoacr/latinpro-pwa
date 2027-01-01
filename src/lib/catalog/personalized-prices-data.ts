import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

import type { BundleInput, PersonalizedPrices, QuantityCount } from "./personalized-prices";

/*
 * Reads and writes of the personalized prices with the signed-in admin's client: RLS lets only an
 * active admin write, the triggers of migration 20270114100000 keep the rules and the audit
 * triggers of settings and personalized_tiers record both prices.
 */

type Client = SupabaseClient<Database>;

const UNIT_PRICE_KEY = "personalized_unit_price_cop";

export async function loadPersonalizedPrices(client: Client): Promise<PersonalizedPrices> {
  const [unit, bundles] = await Promise.all([
    client.from("settings").select("value").eq("key", UNIT_PRICE_KEY).maybeSingle(),
    client.from("personalized_tiers").select("id, quantity, price_cop, active").order("quantity"),
  ]);
  if (unit.error) throw new Error(`settings: ${unit.error.code}`);
  if (bundles.error) throw new Error(`personalized_tiers: ${bundles.error.code}`);
  const unitPriceCop = Number(unit.data?.value);
  if (!Number.isInteger(unitPriceCop) || unitPriceCop < 1) throw new Error(`settings: ${UNIT_PRICE_KEY}`);
  return {
    unitPriceCop,
    bundles: bundles.data.map(({ id, quantity, price_cop, active }) => ({ id, quantity, priceCop: price_cop, active })),
  };
}

export async function loadQuantityCounts(client: Client): Promise<QuantityCount[]> {
  const { data, error } = await client.rpc("personalized_quantities_next_month");
  if (error) throw new Error(`personalized_quantities_next_month: ${error.code}`);
  return data;
}

/** "conflict": another admin changed a price meanwhile, and the rules no longer hold. */
export type WriteResult = "saved" | "duplicate" | "conflict" | "missing" | "error";

function writeResult(context: string, data: unknown[] | null, error: { code: string } | null): WriteResult {
  if (error) {
    console.error(`${context}: ${error.code}`);
    if (error.code === "23505") return "duplicate";
    return error.code === "23514" ? "conflict" : "error";
  }
  return data?.length ? "saved" : "missing";
}

export async function saveUnitPrice(client: Client, unitPriceCop: number): Promise<WriteResult> {
  const { data, error } = await client
    .from("settings")
    .update({ value: unitPriceCop })
    .eq("key", UNIT_PRICE_KEY)
    .select("key");
  return writeResult("saveUnitPrice", data, error);
}

export async function saveBundle(client: Client, id: string | null, input: BundleInput): Promise<WriteResult> {
  const row = { quantity: input.quantity, price_cop: input.priceCop, active: input.active };
  const table = client.from("personalized_tiers");
  const { data, error } = await (id ? table.update(row).eq("id", id) : table.insert(row)).select("id");
  return writeResult("saveBundle", data, error);
}
