import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { CoachList } from "@/components/admin/coaches/coach-list";
import { listCoaches } from "@/lib/coaches/list";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Entrenadores",
  robots: { index: false },
};

async function CoachesSection() {
  // Supabase Auth reads the clock as soon as the client exists: keep it out of every
  // prerender (same as the athlete list).
  await io();
  const supabase = await createClient();
  return <CoachList coaches={await listCoaches(supabase)} />;
}

/**
 * Admin coach list ("Admin · … · entrenadores"), read on the server with the signed-in
 * admin's client (RLS). "Cargando" and "error carga" are the designed states shared
 * with the athlete list (error in `error.tsx`).
 */
export default function CoachesPage() {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <CoachesSection />
    </Suspense>
  );
}
