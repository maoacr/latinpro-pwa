import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { CoachList } from "@/components/admin/coaches/coach-list";
import { GroupForm } from "@/components/admin/groups/group-form";
import { PackageListLoading } from "@/components/admin/packages/package-list-states";
import { listActiveDisciplines } from "@/lib/athletes/list";
import { listActiveCoaches } from "@/lib/groups/groups";
import { createClient } from "@/lib/supabase/server";

import { saveGroupAction } from "../actions";

export const metadata: Metadata = {
  title: "Nuevo grupo",
  robots: { index: false },
};

async function NewGroupSection() {
  await io();
  const supabase = await createClient();
  const [disciplines, coaches] = await Promise.all([
    listActiveDisciplines(supabase),
    listActiveCoaches(supabase),
  ]);
  // Every group needs an active coach: without one, the designed "Aún no hay
  // entrenadores" leads to the screen that comes first.
  if (coaches.length === 0) return <CoachList coaches={[]} />;
  return (
    <GroupForm
      group={null}
      disciplines={disciplines}
      coaches={coaches}
      action={saveGroupAction.bind(null, null)}
    />
  );
}

/** "Admin · … · grupo nuevo". */
export default function NewGroupPage() {
  return (
    <Suspense fallback={<PackageListLoading />}>
      <NewGroupSection />
    </Suspense>
  );
}
