import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { PackageForm } from "@/components/admin/packages/package-form";
import { PackageListLoading } from "@/components/admin/packages/package-list-states";
import { listActiveDisciplines } from "@/lib/athletes/list";
import { createClient } from "@/lib/supabase/server";

import { savePackageAction } from "../actions";

export const metadata: Metadata = {
  title: "Nuevo paquete",
  robots: { index: false },
};

async function NewPackageSection() {
  await io();
  const supabase = await createClient();
  const disciplines = await listActiveDisciplines(supabase);
  return (
    <PackageForm pkg={null} disciplines={disciplines} action={savePackageAction.bind(null, null)} />
  );
}

/** "Nuevo paquete" (S12): the designed form with no package loaded. */
export default function NewPackagePage() {
  return (
    <Suspense fallback={<PackageListLoading />}>
      <NewPackageSection />
    </Suspense>
  );
}
