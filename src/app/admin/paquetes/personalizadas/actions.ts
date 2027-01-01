"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { callerIsActiveAdmin } from "@/lib/athletes/create-athlete";
import { PACKAGES_PATH } from "@/lib/catalog/packages-schema";
import {
  type BundleErrors,
  type BundleValues,
  PRICE_MESSAGES,
  type PersonalizedPrices,
  type PriceEffect,
  duplicateBundleMessage,
  parseBundle,
  parseUnitPrice,
  priceEffects,
  priceEffectsSchema,
  sameEffects,
} from "@/lib/catalog/personalized-prices";
import {
  type WriteResult,
  loadPersonalizedPrices,
  loadQuantityCounts,
  saveBundle,
  saveUnitPrice,
} from "@/lib/catalog/personalized-prices-data";
import { createClient } from "@/lib/supabase/server";

/*
 * Server actions of the personalized prices (ADR-0009, log L93). The caller must be an active
 * admin, checked here and by RLS. When a change makes somebody pay another price from the next
 * charge on, the first call saves nothing and answers who; the form sends it again with exactly
 * what the admin saw.
 */

export type SavePriceResult =
  | { status: "saved" }
  | { status: "invalid"; errors: BundleErrors }
  | { status: "confirm"; effects: PriceEffect[] }
  | { status: "error"; message?: string };

type Client = Awaited<ReturnType<typeof createClient>>;

type Change = {
  after: PersonalizedPrices;
  write: () => Promise<WriteResult>;
  /** Quantity of the bundle, for the message of a duplicate. */
  quantity?: number;
};

const ERROR: SavePriceResult = { status: "error" };

async function change(
  context: string,
  seen: PriceEffect[] | null,
  plan: (client: Client, before: PersonalizedPrices) => Change | SavePriceResult,
): Promise<SavePriceResult> {
  const confirmed = priceEffectsSchema.nullable().safeParse(seen);
  if (!confirmed.success) return ERROR;
  try {
    const client = await createClient();
    if (!(await callerIsActiveAdmin(client))) return ERROR;
    const [before, counts] = await Promise.all([loadPersonalizedPrices(client), loadQuantityCounts(client)]);
    const planned = plan(client, before);
    if ("status" in planned) return planned;

    const effects = priceEffects(counts, before, planned.after);
    if (effects.length > 0 && !sameEffects(effects, confirmed.data ?? [])) return { status: "confirm", effects };

    const result = await planned.write();
    if (result === "duplicate") {
      const quantity = planned.quantity ?? 0;
      return { status: "invalid", errors: { quantity: duplicateBundleMessage({ quantity, active: true }) } };
    }
    if (result === "conflict") return { status: "error", message: PRICE_MESSAGES.notCheaper };
    if (result === "missing") return { status: "error", message: PRICE_MESSAGES.notFound };
    if (result === "error") return ERROR;
    revalidatePath(PACKAGES_PATH, "layout");
    return { status: "saved" };
  } catch (error) {
    console.error(`${context}: ${error instanceof Error ? error.message : String(error)}`);
    return ERROR;
  }
}

/** "Precio por clase": what a personalized class costs without a bundle. */
export async function saveUnitPriceAction(value: string, seen: PriceEffect[] | null): Promise<SavePriceResult> {
  if (typeof value !== "string") return ERROR;
  return change("saveUnitPrice", seen, (client, before) => {
    const parsed = parseUnitPrice(value, before);
    if (!parsed.ok) return { status: "invalid", errors: { priceCop: parsed.errors } };
    return {
      after: { ...before, unitPriceCop: parsed.value },
      write: () => saveUnitPrice(client, parsed.value),
    };
  });
}

/** A bundle; `id` is null when creating it. */
export async function saveBundleAction(
  id: string | null,
  values: BundleValues,
  seen: PriceEffect[] | null,
): Promise<SavePriceResult> {
  if (id !== null && !z.uuid().safeParse(id).success) return ERROR;
  return change("saveBundle", seen, (client, before) => {
    if (id !== null && !before.bundles.some((bundle) => bundle.id === id)) {
      return { status: "error", message: PRICE_MESSAGES.notFound };
    }
    const parsed = parseBundle(values, before, id);
    if (!parsed.ok) return { status: "invalid", errors: parsed.errors };
    const bundle = { id: id ?? "", ...parsed.value };
    return {
      after: { ...before, bundles: [...before.bundles.filter((other) => other.id !== id), bundle] },
      write: () => saveBundle(client, id, parsed.value),
      quantity: bundle.quantity,
    };
  });
}
