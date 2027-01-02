import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { reactivateAthleteAction } from "@/app/admin/deportistas/actions";
import { ProfileScreenTitle } from "@/components/admin/athletes/athlete-profile";
import { ReactivateForm } from "@/components/admin/athletes/status-forms";
import { FormLoading } from "@/components/loading/screens";
import { athleteProfilePath } from "@/lib/athletes/filters";
import { athleteDisplayName } from "@/lib/athletes/profile";
import { statusReasonText } from "@/lib/athletes/status-reasons";

import { type ProfileParams, loadProfile } from "../load";

export const metadata: Metadata = {
  title: "Reactivar deportista",
  robots: { index: false },
};

async function Reactivate({ params }: { params: ProfileParams }) {
  const { profile } = await loadProfile(params);
  if (profile.status === "active") redirect(athleteProfilePath(profile.id));
  return (
    <div className="flex flex-col gap-section">
      <ProfileScreenTitle title="Reactivar deportista" />
      <ReactivateForm
        athleteId={profile.id}
        name={athleteDisplayName(profile)}
        status={profile.status}
        reason={statusReasonText(profile.statusReasonKind, profile.statusReason)}
        action={reactivateAthleteAction.bind(null, profile.id)}
      />
    </div>
  );
}

/** "Admin · … · deportista reactivar" (S8, ADR-0036). */
export default function ReactivatePage({ params }: { params: ProfileParams }) {
  return (
    <Suspense fallback={<FormLoading fields={1} />}>
      <Reactivate params={params} />
    </Suspense>
  );
}
