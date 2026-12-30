import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { CoachEdit } from "@/components/admin/coaches/coach-edit";
import { getCoach } from "@/lib/coaches/manage-coach";
import { signPhotoUrl } from "@/lib/photos/store";
import { createClient } from "@/lib/supabase/server";

import { removeCoachPhotoAction, saveCoachPhotoAction, updateCoachAction } from "../actions";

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

  return (
    <CoachEdit
      coach={coach}
      photoUrl={await signPhotoUrl(supabase, coach.photoPath)}
      updateAction={updateCoachAction.bind(null, coach.id)}
      savePhotoAction={saveCoachPhotoAction.bind(null, coach.id)}
      removePhotoAction={removeCoachPhotoAction.bind(null, coach.id)}
    />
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
