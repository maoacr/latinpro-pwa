import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { unlockAccountAction } from "@/app/admin/configuracion/cuentas/actions";
import { deleteDocumentsOfAction, deletePersonDocumentAction } from "@/app/admin/documentos/actions";
import { AccountLockNote } from "@/components/admin/accounts/account-lock";
import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { CoachAccess } from "@/components/admin/coaches/coach-access";
import { CoachEdit } from "@/components/admin/coaches/coach-edit";
import { PersonDocuments } from "@/components/documents/person-documents";
import { loadAccountLock } from "@/lib/auth/account-locks-data";
import { coachDeletionBlock } from "@/lib/coaches/leave-coach";
import { getCoach } from "@/lib/coaches/manage-coach";
import { loadChecklist } from "@/lib/documents/data";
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

  const [photoUrl, block, items, lock] = await Promise.all([
    signPhotoUrl(supabase, coach.photoPath),
    coachDeletionBlock(supabase, coach.id),
    loadChecklist(supabase, "coach", coach.id),
    coach.status === "active" ? loadAccountLock(supabase, coach.id) : null,
  ]);

  const out = coach.status === "retired";
  // Someone who left owes nothing: only what she delivered is worth a section.
  const documents = !out || items.some(({ document }) => document);
  return (
    <div className="flex flex-col gap-6">
      <CoachEdit
        coach={coach}
        photoUrl={photoUrl}
        updateAction={updateCoachAction.bind(null, coach.id)}
        savePhotoAction={saveCoachPhotoAction.bind(null, coach.id)}
        removePhotoAction={removeCoachPhotoAction.bind(null, coach.id)}
        notice={
          <AccountLockNote
            name={`${coach.firstName} ${coach.firstSurname}`}
            lock={lock}
            action={unlockAccountAction.bind(null, coach.id)}
          />
        }
      />
      {documents ? (
        <div className="flex flex-col gap-4">
          <h2 className="m-0 text-lg leading-[1.3] font-bold">Documentos</h2>
          <PersonDocuments
            audience="coach"
            personId={coach.id}
            out={out}
            items={items}
            deleteDocument={deletePersonDocumentAction}
            deleteAll={deleteDocumentsOfAction.bind(null, coach.id)}
          />
        </div>
      ) : null}
      <CoachAccess coach={coach} lock={lock} block={block} deleteAction={deleteCoachAction.bind(null, coach.id)} />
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
