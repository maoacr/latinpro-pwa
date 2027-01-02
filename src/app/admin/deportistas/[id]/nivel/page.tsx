import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { changeEnrollmentAction } from "@/app/admin/deportistas/actions";
import { ProfileScreenTitle } from "@/components/admin/athletes/athlete-profile";
import { ChangeEnrollmentForm } from "@/components/admin/athletes/profile-forms";
import { FormLoading } from "@/components/loading/screens";
import { athleteDisplayName } from "@/lib/athletes/profile";

import { type ProfileParams, type ProfileSearchParams, firstParam, loadProfile } from "../load";

export const metadata: Metadata = {
  title: "Cambiar nivel",
  robots: { index: false },
};

async function ChangeLevel({
  params,
  searchParams,
}: {
  params: ProfileParams;
  searchParams: ProfileSearchParams;
}) {
  const { profile } = await loadProfile(params);
  const enrollmentId = firstParam((await searchParams).inscripcion);
  const enrollment = profile.enrollments.find((item) => item.id === enrollmentId);
  // Porras has no levels to change (L65).
  if (!enrollment?.hasLevels) notFound();
  return (
    <div className="flex flex-col gap-section">
      <ProfileScreenTitle
        title="Cambiar nivel"
        subtitle={`${athleteDisplayName(profile)} · ${enrollment.discipline}`}
      />
      <ChangeEnrollmentForm
        athleteId={profile.id}
        current={{ modality: enrollment.modality, level: enrollment.level }}
        registeredOn={profile.registeredOn}
        action={changeEnrollmentAction.bind(null, profile.id, enrollment.id)}
      />
    </div>
  );
}

/** "Admin · … · deportista cambiar nivel" (S8). */
export default function ChangeLevelPage({
  params,
  searchParams,
}: {
  params: ProfileParams;
  searchParams: ProfileSearchParams;
}) {
  return (
    <Suspense fallback={<FormLoading fields={2} />}>
      <ChangeLevel params={params} searchParams={searchParams} />
    </Suspense>
  );
}
