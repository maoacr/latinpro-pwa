import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { note } from "@/components/admin/athletes/styles";
import { PackageList } from "@/components/admin/packages/package-list";
import { PackageListLoading } from "@/components/admin/packages/package-list-states";
import { PersonalizedPriceList } from "@/components/admin/packages/personalized-price-list";
import { listPackages } from "@/lib/catalog/packages";
import { nextChargeDay, priceNote } from "@/lib/catalog/personalized-prices";
import { loadPersonalizedPrices } from "@/lib/catalog/personalized-prices-data";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Paquetes",
  robots: { index: false },
};

async function PackagesSection() {
  // Supabase Auth reads the clock as soon as the client exists: keep it out of every
  // prerender (same as the athlete list).
  await io();
  const supabase = await createClient();
  const [packages, prices] = await Promise.all([listPackages(supabase), loadPersonalizedPrices(supabase)]);
  return (
    <div className="flex flex-col gap-10">
      <PackageList packages={packages} />
      <PersonalizedPriceList prices={prices} />
      <p role="note" className={note}>
        {priceNote(nextChargeDay())}
      </p>
    </div>
  );
}

/**
 * Admin package list (S12, "Admin · … · paquetes") with the prices of the personalized classes
 * (log L93), read on the server with the signed-in admin's client (RLS). The load error is the designed card in `error.tsx`.
 */
export default function PackagesPage() {
  return (
    <Suspense fallback={<PackageListLoading />}>
      <PackagesSection />
    </Suspense>
  );
}
