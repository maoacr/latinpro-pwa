import type { Metadata } from "next";
import { Suspense } from "react";

import {
  addEnrollmentAction,
  cancelScheduledLevelChangeAction,
  updateAthleteDetailsAction,
} from "@/app/admin/deportistas/actions";
import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { AthleteProfileView } from "@/components/admin/athletes/athlete-profile";
import { listActiveDisciplines } from "@/lib/athletes/list";
import { confirmManualPaymentAction, createFirstMonthChargeAction } from "@/app/admin/pagos/actions";
import { PaymentsTab } from "@/components/admin/athletes/payments-tab";
import { type ProfileTab, athleteProfilePath } from "@/lib/athletes/filters";
import { athleteDisplayName } from "@/lib/athletes/profile";
import { listAthleteGroups } from "@/lib/groups/groups";
import { manualPaymentTarget } from "@/lib/payments/admin";
import { hasPlanInForce, loadProfilePayments } from "@/lib/payments/admin-data";
import { loadPaymentSettings } from "@/lib/payments/athlete-data";
import { bogotaMonth } from "@/lib/payments/month";
import { signPhotoUrl } from "@/lib/photos/store";

import { type ProfileParams, type ProfileSearchParams, firstParam, loadProfile } from "./load";

export const metadata: Metadata = {
  title: "Perfil",
  robots: { index: false },
};

async function Profile({
  params,
  searchParams,
}: {
  params: ProfileParams;
  searchParams: ProfileSearchParams;
}) {
  const { profile, supabase } = await loadProfile(params);
  const tabParam = firstParam((await searchParams).tab);
  const tab: ProfileTab = tabParam === "plan" || tabParam === "pagos" ? tabParam : "datos";
  const [photoUrl, disciplines, groups] = await Promise.all([
    signPhotoUrl(supabase, profile.photoPath),
    tab === "plan" ? listActiveDisciplines(supabase) : [],
    tab === "pagos" ? [] : listAthleteGroups(supabase, profile.id),
  ]);
  let payments: React.ReactNode = null;
  if (tab === "pagos") {
    const month = bogotaMonth();
    const [rows, settings, planInForce] = await Promise.all([
      loadProfilePayments(supabase, profile.id),
      loadPaymentSettings(supabase),
      hasPlanInForce(supabase, profile.id, month),
    ]);
    const canCreateFirstCharge =
      profile.status === "active" && !planInForce && !rows.some((row) => row.period <= month);
    const target = manualPaymentTarget(rows);
    payments = (
      <PaymentsTab
        payments={rows}
        dueEndDay={settings.dueEndDay}
        returnHref={athleteProfilePath(profile.id, "pagos")}
        manualAction={target ? confirmManualPaymentAction.bind(null, target.id) : null}
        firstMonth={
          canCreateFirstCharge
            ? { period: month, action: createFirstMonthChargeAction.bind(null, profile.id) }
            : null
        }
      />
    );
  }
  return (
    <AthleteProfileView
      profile={profile}
      name={athleteDisplayName(profile)}
      photoUrl={photoUrl}
      tab={tab}
      groups={groups}
      disciplines={disciplines}
      updateDetails={updateAthleteDetailsAction.bind(null, profile.id)}
      addEnrollment={addEnrollmentAction.bind(null, profile.id)}
      cancelScheduledChange={cancelScheduledLevelChangeAction.bind(null, profile.id)}
      payments={payments}
    />
  );
}

/** "Admin · … · deportista perfil" (S8): tabs "Datos", "Plan y nivel" and "Pagos" (P4b). */
export default function AthleteProfilePage({
  params,
  searchParams,
}: {
  params: ProfileParams;
  searchParams: ProfileSearchParams;
}) {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <Profile params={params} searchParams={searchParams} />
    </Suspense>
  );
}
