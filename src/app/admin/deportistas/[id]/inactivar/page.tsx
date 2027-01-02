import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { inactivateAthleteAction } from "@/app/admin/deportistas/actions";
import { ProfileScreenTitle } from "@/components/admin/athletes/athlete-profile";
import { InactivateForm } from "@/components/admin/athletes/status-forms";
import { FormLoading } from "@/components/loading/screens";
import { athleteProfilePath } from "@/lib/athletes/filters";
import { athleteDisplayName } from "@/lib/athletes/profile";

import { type ProfileParams, loadProfile } from "../load";

export const metadata: Metadata = {
  title: "Pasar a Inactiva",
  robots: { index: false },
};

async function Inactivate({ params }: { params: ProfileParams }) {
  const { profile } = await loadProfile(params);
  if (profile.status !== "active") redirect(athleteProfilePath(profile.id));
  return (
    <div className="flex flex-col gap-section">
      <ProfileScreenTitle title="Pasar a Inactiva" />
      <InactivateForm
        athleteId={profile.id}
        name={athleteDisplayName(profile)}
        action={inactivateAthleteAction.bind(null, profile.id)}
      />
    </div>
  );
}

/** "Pasar a Inactiva" (S8, ADR-0036): confirmation with a required reason. */
export default function InactivatePage({ params }: { params: ProfileParams }) {
  return (
    <Suspense fallback={<FormLoading fields={2} />}>
      <Inactivate params={params} />
    </Suspense>
  );
}
