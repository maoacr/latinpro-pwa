import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { CancelGroupClass } from "@/components/admin/hours/cancel-group-class";
import { DeleteGroup } from "@/components/admin/groups/delete-group";
import { GroupForm } from "@/components/admin/groups/group-form";
import { FormLoading } from "@/components/loading/screens";
import { bogotaDate } from "@/lib/attendance/dates";
import { listActiveDisciplines } from "@/lib/athletes/list";
import { countGroupAthletes, getGroup, listActiveCoaches } from "@/lib/groups/groups";
import { loadGroupChanges } from "@/lib/hours/data";
import { comingClasses } from "@/lib/hours/hours";
import { createClient } from "@/lib/supabase/server";

import { deleteGroupAction, saveGroupAction } from "../actions";
import { cancelGroupClassAction } from "../hours-actions";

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

  const today = bogotaDate(new Date());
  const [disciplines, coaches, athletes, changes] = await Promise.all([
    listActiveDisciplines(supabase),
    listActiveCoaches(supabase),
    countGroupAthletes(supabase, group.id),
    loadGroupChanges(supabase, today),
  ]);

  return (
    <div className="flex flex-col gap-section">
      <GroupForm
        group={group}
        disciplines={disciplines}
        coaches={coaches}
        action={saveGroupAction.bind(null, group.id)}
      />
      <div className="flex flex-col gap-3 md:flex-row">
        <CancelGroupClass
          classes={comingClasses(group.slots, changes.filter(({ groupId }) => groupId === group.id), today)}
          action={cancelGroupClassAction.bind(null, group.id)}
        />
        <DeleteGroup name={group.name} athletes={athletes} action={deleteGroupAction.bind(null, group.id)} />
      </div>
    </div>
  );
}

/** "Editar grupo" and "grupo borrar". An unknown id renders the designed 404. */
export default function EditGroupPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<FormLoading />}>
      <EditGroupSection params={params} />
    </Suspense>
  );
}
