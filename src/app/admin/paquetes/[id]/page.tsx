import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PackageForm } from "@/components/admin/packages/package-form";
import { PackageListLoading } from "@/components/admin/packages/package-list-states";
import { listActiveDisciplines } from "@/lib/athletes/list";
import { getPackage } from "@/lib/catalog/packages";
import { createClient } from "@/lib/supabase/server";

import { savePackageAction } from "../actions";

export const metadata: Metadata = {
  title: "Editar paquete",
  robots: { index: false },
};

type Params = Promise<{ id: string }>;

async function EditPackageSection({ params }: { params: Params }) {
  // Supabase Auth reads the clock as soon as the client exists: keep it out of every
  // prerender (same as the athlete profile).
  await io();
  const { id } = await params;
  const supabase = await createClient();
  const [pkg, disciplines] = await Promise.all([
    getPackage(supabase, id),
    listActiveDisciplines(supabase),
  ]);
  if (!pkg) notFound();

  return (
    <PackageForm pkg={pkg} disciplines={disciplines} action={savePackageAction.bind(null, id)} />
  );
}

/**
 * "Editar paquete" (S12). An unknown id renders the designed 404 (`not-found.tsx`),
 * the same as an unknown athlete.
 */
export default function EditPackagePage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<PackageListLoading />}>
      <EditPackageSection params={params} />
    </Suspense>
  );
}
