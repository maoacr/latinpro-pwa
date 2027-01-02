import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { retireAthleteAction } from "@/app/admin/deportistas/actions";
import { ProfileScreenTitle } from "@/components/admin/athletes/athlete-profile";
import { RetireForm } from "@/components/admin/athletes/status-forms";
import { FormLoading } from "@/components/loading/screens";
import { athleteProfilePath } from "@/lib/athletes/filters";
import { athleteDisplayName } from "@/lib/athletes/profile";

import { type ProfileParams, loadProfile } from "../load";

export const metadata: Metadata = {
  title: "Retirar deportista",
  robots: { index: false },
};

async function Retire({ params }: { params: ProfileParams }) {
  const { profile } = await loadProfile(params);
  if (profile.status === "retired") redirect(athleteProfilePath(profile.id));
  return (
    <div className="flex flex-col gap-section">
      <ProfileScreenTitle title="Retirar deportista" />
      <RetireForm
        athleteId={profile.id}
        name={athleteDisplayName(profile)}
        action={retireAthleteAction.bind(null, profile.id)}
      />
    </div>
  );
}

/** "Admin · … · deportista retiro" (S8, ADR-0036). */
export default function RetirePage({ params }: { params: ProfileParams }) {
  return (
    <Suspense fallback={<FormLoading fields={2} />}>
      <Retire params={params} />
    </Suspense>
  );
}
