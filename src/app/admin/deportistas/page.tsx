import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { AthleteList } from "@/components/admin/athletes/athlete-list";
import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { parseAthleteFilters } from "@/lib/athletes/filters";
import { listAthletes } from "@/lib/athletes/list";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Deportistas",
  robots: { index: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function AthletesSection({ searchParams }: { searchParams: SearchParams }) {
  // Supabase Auth reads the clock as soon as the client exists: keep it out of every
  // prerender (same as getCurrentAccount).
  await io();
  const filters = parseAthleteFilters(await searchParams);
  const supabase = await createClient();
  const athletes = await listAthletes(supabase, filters);
  return <AthleteList filters={filters} athletes={athletes} />;
}

/**
 * Admin athlete list (S7, "Admin · … · deportistas"), read on the server with the
 * signed-in admin's client (RLS). Loading and error states are the designed
 * "deportistas cargando / error carga" artboards (error in `error.tsx`).
 */
export default function AthletesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <AthletesSection searchParams={searchParams} />
    </Suspense>
  );
}
