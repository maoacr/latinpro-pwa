import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { DeleteGroup } from "@/components/admin/groups/delete-group";
import { GroupForm } from "@/components/admin/groups/group-form";
import { PackageListLoading } from "@/components/admin/packages/package-list-states";
import { listActiveDisciplines } from "@/lib/athletes/list";
import { busySlots } from "@/lib/groups/clashes";
import { countGroupAthletes, getGroup, listActiveCoaches, listGroups } from "@/lib/groups/groups";
import { createClient } from "@/lib/supabase/server";

import { deleteGroupAction, saveGroupAction } from "../actions";

export const metadata: Metadata = {
  title: "Editar grupo",
  robots: { index: false },
};

type Params = Promise<{ id: string }>;

async function EditGroupSection({ params }: { params: Params }) {
  await io();
  const { id } = await params;
  const supabase = await createClient();
  const group = await getGroup(supabase, id);
  if (!group) notFound();

  const [disciplines, coaches, groups, athletes] = await Promise.all([
    listActiveDisciplines(supabase),
    listActiveCoaches(supabase),
    listGroups(supabase),
    countGroupAthletes(supabase, group.id),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <GroupForm
        group={group}
        disciplines={disciplines}
        coaches={coaches}
        busy={busySlots(groups, group.id)}
        action={saveGroupAction.bind(null, group.id)}
      />
      <div className="flex">
        <DeleteGroup name={group.name} athletes={athletes} action={deleteGroupAction.bind(null, group.id)} />
      </div>
    </div>
  );
}

/** "Editar grupo" and "grupo borrar". An unknown id renders the designed 404. */
export default function EditGroupPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<PackageListLoading />}>
      <EditGroupSection params={params} />
    </Suspense>
  );
}
