import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { setAthleteGroupAction } from "@/app/admin/deportistas/actions";
import { ProfileScreenTitle } from "@/components/admin/athletes/athlete-profile";
import { AthleteGroupForm } from "@/components/admin/athletes/group-form";
import { FormLoading } from "@/components/loading/screens";
import { athleteDisplayName } from "@/lib/athletes/profile";
import { listAthleteGroups, listGroups } from "@/lib/groups/groups";
import { groupAdmits, toGroupOption } from "@/lib/groups/options";
import { scopeLabel } from "@/lib/training/scope";

import { type ProfileParams, type ProfileSearchParams, firstParam, loadProfile } from "../load";

export const metadata: Metadata = {
  title: "Grupo",
  robots: { index: false },
};

async function AthleteGroup({
  params,
  searchParams,
}: {
  params: ProfileParams;
  searchParams: ProfileSearchParams;
}) {
  const { profile, supabase } = await loadProfile(params);
  const enrollmentId = firstParam((await searchParams).inscripcion);
  const enrollment = profile.enrollments.find((item) => item.id === enrollmentId);
  if (!enrollment) notFound();
  const [groups, current] = await Promise.all([listGroups(supabase), listAthleteGroups(supabase, profile.id)]);
  return (
    <div className="flex flex-col gap-section">
      <ProfileScreenTitle
        title="Grupo"
        subtitle={`${athleteDisplayName(profile)} · ${scopeLabel(enrollment)}`}
      />
      <AthleteGroupForm
        athleteId={profile.id}
        scope={{ disciplineId: enrollment.disciplineId, modality: enrollment.modality, level: enrollment.level }}
        groups={groups.map(toGroupOption)}
        currentGroupId={current.find((group) => groupAdmits(group, enrollment))?.id ?? ""}
        action={setAthleteGroupAction.bind(null, profile.id)}
      />
    </div>
  );
}

/** Group of one enrollment (P5; ADR-0010, ADR-0037 L59). No artboard: "cambiar nivel" pattern. */
export default function AthleteGroupPage({
  params,
  searchParams,
}: {
  params: ProfileParams;
  searchParams: ProfileSearchParams;
}) {
  return (
    <Suspense fallback={<FormLoading fields={2} />}>
      <AthleteGroup params={params} searchParams={searchParams} />
    </Suspense>
  );
}
