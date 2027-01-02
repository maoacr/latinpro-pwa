import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { requestGuardianChangeAction } from "@/app/admin/deportistas/actions";
import { ProfileScreenTitle } from "@/components/admin/athletes/athlete-profile";
import { GuardianChangeRequestForm } from "@/components/admin/athletes/guardian-change-form";
import { ASK_CHANGE } from "@/components/guardians/words";
import { FormLoading } from "@/components/loading/screens";
import { bogotaDate } from "@/lib/attendance/dates";
import { athleteProfilePath } from "@/lib/athletes/filters";
import { athleteDisplayName } from "@/lib/athletes/profile";
import { canChangeMainGuardian, loadAthleteRecord } from "@/lib/athletes/record";
import { loadGuardians } from "@/lib/guardians/data";

import { type ProfileParams, loadProfile } from "../load";

export const metadata: Metadata = {
  title: ASK_CHANGE,
  robots: { index: false },
};

async function ChangeGuardian({ params }: { params: ProfileParams }) {
  const { profile, supabase } = await loadProfile(params);
  const [record, { guardians, seen }] = await Promise.all([
    loadAthleteRecord(supabase, profile.id),
    loadGuardians(supabase, profile.id),
  ]);
  const backHref = athleteProfilePath(profile.id);
  // Her record says what is waiting, or why there is nothing to change.
  if (!canChangeMainGuardian(record, profile, bogotaDate(new Date()))) redirect(backHref);
  return (
    <div className="flex flex-col gap-section">
      <ProfileScreenTitle title={ASK_CHANGE} subtitle={athleteDisplayName(profile)} />
      <GuardianChangeRequestForm
        guardians={guardians}
        emergency={record.emergency}
        seen={seen}
        backHref={backHref}
        requestAction={requestGuardianChangeAction.bind(null, profile.id)}
      />
    </div>
  );
}

/** Asks for another main guardian (ADR-0021, L102): it happens when that person accepts the terms. */
export default function ChangeGuardianPage({ params }: { params: ProfileParams }) {
  return (
    <Suspense fallback={<FormLoading />}>
      <ChangeGuardian params={params} />
    </Suspense>
  );
}
