import type { Metadata } from "next";
import { Suspense } from "react";

import { correctAthleteDocumentAction } from "@/app/admin/deportistas/actions";
import { DocumentForm } from "@/components/admin/accounts/document-form";
import { FormLoading } from "@/components/loading/screens";
import { athleteProfilePath } from "@/lib/athletes/filters";
import { athleteDisplayName } from "@/lib/athletes/profile";

import { type ProfileParams, loadProfile } from "../load";

export const metadata: Metadata = {
  title: "Corregir documento",
  robots: { index: false },
};

async function CorrectDocument({ params }: { params: ProfileParams }) {
  const { profile } = await loadProfile(params);
  const name = athleteDisplayName(profile);
  return (
    <DocumentForm
      role="athlete"
      name={name}
      username={profile.username}
      current={{ docType: profile.docType, docNumber: profile.docNumber }}
      back={{ href: athleteProfilePath(profile.id), label: "Volver al perfil" }}
      action={correctAthleteDocumentAction.bind(null, profile.id)}
    />
  );
}

/** Type or number of an athlete's document (ADR-0007, L86). */
export default function CorrectDocumentPage({ params }: { params: ProfileParams }) {
  return (
    <Suspense fallback={<FormLoading fields={2} />}>
      <CorrectDocument params={params} />
    </Suspense>
  );
}
