import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { createAthleteAction } from "@/app/admin/deportistas/actions";
import { AthleteForm } from "@/components/admin/athletes/athlete-form";
import { listActiveDisciplines } from "@/lib/athletes/list";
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
  const disciplines = await listActiveDisciplines(supabase);
  return <AthleteForm disciplines={disciplines} action={createAthleteAction} />;
}

/** "Admin · … · deportista crear" and, after saving, "deportista credencial" (S7). */
export default function NewAthletePage() {
  return (
    <Suspense fallback={null}>
      <NewAthleteForm />
    </Suspense>
  );
}
