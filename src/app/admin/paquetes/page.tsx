import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { PackageList } from "@/components/admin/packages/package-list";
import { PackageListLoading } from "@/components/admin/packages/package-list-states";
import { listPackages } from "@/lib/catalog/packages";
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
  return <PackageList packages={await listPackages(supabase)} />;
}

/**
 * Admin package list (S12, "Admin · … · paquetes"), read on the server with the
 * signed-in admin's client (RLS). The load error is the designed card in `error.tsx`.
 */
export default function PackagesPage() {
  return (
    <Suspense fallback={<PackageListLoading />}>
      <PackagesSection />
    </Suspense>
  );
}
