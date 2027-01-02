import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { savePersonDocumentAction } from "@/app/admin/documentos/actions";
import { ProfileScreenTitle } from "@/components/admin/athletes/athlete-profile";
import { UploadScreen } from "@/components/documents/upload-screen";
import { FormLoading } from "@/components/loading/screens";
import { getCoach } from "@/lib/coaches/manage-coach";
import { loadChecklist, loadDocumentLimit } from "@/lib/documents/data";
import { personDocumentsPath } from "@/lib/documents/paths";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Subir documento",
  robots: { index: false },
};

type Params = Promise<{ id: string; solicitud: string }>;

async function Upload({ params }: { params: Params }) {
  await io();
  const { id, solicitud } = await params;
  const supabase = await createClient();
  const coach = await getCoach(supabase, id);
  if (!coach) notFound();
  const backHref = personDocumentsPath("coach", coach.id);
  if (coach.status === "retired") redirect(backHref);
  const [items, maxBytes] = await Promise.all([
    loadChecklist(supabase, "coach", coach.id),
    loadDocumentLimit(supabase),
  ]);
  return (
    <div className="flex flex-col gap-section">
      <ProfileScreenTitle title="Subir documento" subtitle={`${coach.firstName} ${coach.firstSurname}`} />
      <UploadScreen
        ownerId={coach.id}
        requestId={solicitud}
        items={items}
        maxBytes={maxBytes}
        action={savePersonDocumentAction.bind(null, coach.id)}
        backHref={backHref}
      />
    </div>
  );
}

/** The admin uploads a requested document for a coach (ADR-0033, L88). */
export default function UploadCoachDocumentPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<FormLoading fields={1} />}>
      <Upload params={params} />
    </Suspense>
  );
}
