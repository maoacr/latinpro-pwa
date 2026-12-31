import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { BundleForm } from "@/components/admin/packages/bundle-form";
import { PackageListLoading } from "@/components/admin/packages/package-list-states";
import { FreshOnVisit } from "@/components/fresh-on-visit";
import { nextChargeDay } from "@/lib/catalog/personalized-prices";
import { loadPersonalizedPrices } from "@/lib/catalog/personalized-prices-data";
import { createClient } from "@/lib/supabase/server";

import { saveBundleAction } from "../actions";

export const metadata: Metadata = {
  title: "Nuevo paquete de personalizadas",
  robots: { index: false },
};

async function NewBundle() {
  await io();
  const prices = await loadPersonalizedPrices(await createClient());
  return (
    <FreshOnVisit>
      <BundleForm bundle={null} prices={prices} chargeDay={nextChargeDay()} action={saveBundleAction.bind(null, null)} />
    </FreshOnVisit>
  );
}

/** "Nuevo paquete de personalizadas" (ADR-0009, log L93). */
export default function NewBundlePage() {
  return (
    <Suspense fallback={<PackageListLoading />}>
      <NewBundle />
    </Suspense>
  );
}
