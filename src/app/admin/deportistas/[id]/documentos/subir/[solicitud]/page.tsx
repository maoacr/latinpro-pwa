import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { savePersonDocumentAction } from "@/app/admin/documentos/actions";
import { ProfileScreenTitle } from "@/components/admin/athletes/athlete-profile";
import { UploadScreen } from "@/components/documents/upload-screen";
import { FormLoading } from "@/components/loading/screens";
import { athleteDisplayName } from "@/lib/athletes/profile";
import { loadChecklist, loadDocumentLimit } from "@/lib/documents/data";
import { personDocumentsPath } from "@/lib/documents/paths";

import { loadProfile } from "../../../load";

export const metadata: Metadata = {
  title: "Subir documento",
  robots: { index: false },
};

type Params = Promise<{ id: string; solicitud: string }>;

async function Upload({ params }: { params: Params }) {
  const { profile, supabase } = await loadProfile(params);
  const backHref = personDocumentsPath("athlete", profile.id);
  if (profile.status === "retired") redirect(backHref);
  const [items, maxBytes] = await Promise.all([
    loadChecklist(supabase, "athlete", profile.id),
    loadDocumentLimit(supabase),
  ]);
  return (
    <div className="flex flex-col gap-section">
      <ProfileScreenTitle title="Subir documento" subtitle={athleteDisplayName(profile)} />
      <UploadScreen
        ownerId={profile.id}
        requestId={(await params).solicitud}
        items={items}
        maxBytes={maxBytes}
        action={savePersonDocumentAction.bind(null, profile.id)}
        backHref={backHref}
      />
    </div>
  );
}

/** The admin uploads a requested document for an athlete (ADR-0033). */
export default function UploadAthleteDocumentPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<FormLoading fields={1} />}>
      <Upload params={params} />
    </Suspense>
  );
}
