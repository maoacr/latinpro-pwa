import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { BundleForm } from "@/components/admin/packages/bundle-form";
import { PackageListLoading } from "@/components/admin/packages/package-list-states";
import { FreshOnVisit } from "@/components/fresh-on-visit";
import { nextChargeDay } from "@/lib/catalog/personalized-prices";
import { loadPersonalizedPrices } from "@/lib/catalog/personalized-prices-data";
import { createClient } from "@/lib/supabase/server";

import { saveBundleAction } from "../actions";

export const metadata: Metadata = {
  title: "Editar paquete de personalizadas",
  robots: { index: false },
};

type Params = Promise<{ id: string }>;

async function EditBundle({ params }: { params: Params }) {
  await io();
  const { id } = await params;
  const prices = await loadPersonalizedPrices(await createClient());
  const bundle = prices.bundles.find((candidate) => candidate.id === id);
  if (!bundle) notFound();
  return (
    <FreshOnVisit>
      <BundleForm
        // The saved values again, when another visit brings others.
        key={Object.values(bundle).join()}
        bundle={bundle}
        prices={prices}
        chargeDay={nextChargeDay()}
        action={saveBundleAction.bind(null, id)}
      />
    </FreshOnVisit>
  );
}

/** "Editar paquete de personalizadas" (ADR-0009, log L93). An unknown id is the designed 404. */
export default function EditBundlePage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<PackageListLoading />}>
      <EditBundle params={params} />
    </Suspense>
  );
}
