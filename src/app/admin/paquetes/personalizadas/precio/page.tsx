import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { PackageListLoading } from "@/components/admin/packages/package-list-states";
import { UnitPriceForm } from "@/components/admin/packages/unit-price-form";
import { FreshOnVisit } from "@/components/fresh-on-visit";
import { nextChargeDay } from "@/lib/catalog/personalized-prices";
import { loadPersonalizedPrices } from "@/lib/catalog/personalized-prices-data";
import { createClient } from "@/lib/supabase/server";

import { saveUnitPriceAction } from "../actions";

export const metadata: Metadata = {
  title: "Precio por clase personalizada",
  robots: { index: false },
};

async function UnitPrice() {
  await io();
  const prices = await loadPersonalizedPrices(await createClient());
  return (
    <FreshOnVisit>
      <UnitPriceForm key={prices.unitPriceCop} prices={prices} chargeDay={nextChargeDay()} action={saveUnitPriceAction} />
    </FreshOnVisit>
  );
}

/** "Precio por clase" of the personalized classes (ADR-0009, log L93). */
export default function UnitPricePage() {
  return (
    <Suspense fallback={<PackageListLoading />}>
      <UnitPrice />
    </Suspense>
  );
}
