import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { CoachAccess } from "@/components/admin/coaches/coach-access";
import { CoachEdit } from "@/components/admin/coaches/coach-edit";
import { coachDeletionBlock } from "@/lib/coaches/leave-coach";
import { getCoach } from "@/lib/coaches/manage-coach";
import { signPhotoUrl } from "@/lib/photos/store";
import { createClient } from "@/lib/supabase/server";

import { deleteCoachAction, removeCoachPhotoAction, saveCoachPhotoAction, updateCoachAction } from "../actions";

export const metadata: Metadata = {
  title: "Editar entrenador",
  robots: { index: false },
};

type Params = Promise<{ id: string }>;

async function EditCoachSection({ params }: { params: Params }) {
  await io();
  const { id } = await params;
  const supabase = await createClient();
  const coach = await getCoach(supabase, id);
  if (!coach) notFound();

  const [photoUrl, block] = await Promise.all([
    signPhotoUrl(supabase, coach.photoPath),
    coachDeletionBlock(supabase, coach.id),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <CoachEdit
        coach={coach}
        photoUrl={photoUrl}
        updateAction={updateCoachAction.bind(null, coach.id)}
        savePhotoAction={saveCoachPhotoAction.bind(null, coach.id)}
        removePhotoAction={removeCoachPhotoAction.bind(null, coach.id)}
      />
      <CoachAccess coach={coach} block={block} deleteAction={deleteCoachAction.bind(null, coach.id)} />
    </div>
  );
}

/** "Editar entrenador". An unknown id, or someone who is not a coach, renders the 404. */
export default function EditCoachPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <EditCoachSection params={params} />
    </Suspense>
  );
}
