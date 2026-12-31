import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { DocumentForm } from "@/components/admin/accounts/document-form";
import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { getCoach } from "@/lib/coaches/manage-coach";
import { coachPath } from "@/lib/coaches/schema";
import { createClient } from "@/lib/supabase/server";

import { correctCoachDocumentAction } from "../../actions";

export const metadata: Metadata = {
  title: "Corregir documento",
  robots: { index: false },
};

type Params = Promise<{ id: string }>;

async function CorrectDocument({ params }: { params: Params }) {
  await io();
  const { id } = await params;
  const coach = await getCoach(await createClient(), id);
  if (!coach) notFound();

  const name = `${coach.firstName} ${coach.firstSurname}`;
  return (
    <DocumentForm
      role="coach"
      name={name}
      username={coach.username}
      current={{ docType: coach.docType, docNumber: coach.docNumber }}
      back={{ href: coachPath(coach.id), label: "Volver al entrenador" }}
      action={correctCoachDocumentAction.bind(null, coach.id)}
    />
  );
}

/** Type or number of a coach's document (ADR-0007, L86). */
export default function CorrectDocumentPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <CorrectDocument params={params} />
    </Suspense>
  );
}
