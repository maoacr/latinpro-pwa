import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { createAthleteAction } from "@/app/admin/deportistas/actions";
import { AthleteForm } from "@/components/admin/athletes/athlete-form";
import { FormLoading } from "@/components/loading/screens";
import { listActiveDisciplines } from "@/lib/athletes/list";
import { listGroups } from "@/lib/groups/groups";
import { toGroupOption } from "@/lib/groups/options";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Nueva deportista",
  robots: { index: false },
};

async function NewAthleteForm() {
  // Supabase Auth reads the clock as soon as the client exists: keep it out of every
  // prerender (same as getCurrentAccount).
  await io();
  const supabase = await createClient();
  const [disciplines, groups] = await Promise.all([listActiveDisciplines(supabase), listGroups(supabase)]);
  return <AthleteForm disciplines={disciplines} groups={groups.map(toGroupOption)} action={createAthleteAction} />;
}

/** "Admin · … · deportista crear" and, after saving, "deportista credencial" (S7). */
export default function NewAthletePage() {
  return (
    <Suspense fallback={<FormLoading />}>
      <NewAthleteForm />
    </Suspense>
  );
}
