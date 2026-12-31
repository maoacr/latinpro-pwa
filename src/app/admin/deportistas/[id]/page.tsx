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
import { AthleteAttendance } from "@/components/attendance/athlete-attendance";
import { ProfileClasses } from "@/components/personalized/profile-classes";
import { PaymentsTab } from "@/components/admin/athletes/payments-tab";
import { deleteDocumentsOfAction, deletePersonDocumentAction } from "@/app/admin/documentos/actions";
import { PersonDocuments } from "@/components/documents/person-documents";
import { type AthleteStatus, athleteProfilePath, parseProfileTab } from "@/lib/athletes/filters";
import { loadAthleteMonth } from "@/lib/attendance/data";
import { bogotaDate } from "@/lib/attendance/dates";
import { athleteDisplayName } from "@/lib/athletes/profile";
import { loadChecklist } from "@/lib/documents/data";
import { listAthleteGroups } from "@/lib/groups/groups";
import { manualPaymentTarget } from "@/lib/payments/admin";
import { listRange } from "@/lib/personalized/classes";
import { loadPersonalizedClasses, loadPersonalizedSummary } from "@/lib/personalized/data";
import { hasPlanInForce, loadProfilePayments } from "@/lib/payments/admin-data";
import { loadPaymentSettings } from "@/lib/payments/athlete-data";
import { bogotaMonth } from "@/lib/payments/month";
import { signPhotoUrl } from "@/lib/photos/store";
import { loadAthletePlan } from "@/lib/plans/data";

import { type ProfileParams, type ProfileSearchParams, firstParam, loadProfile } from "./load";

export const metadata: Metadata = {
  title: "Perfil",
  robots: { index: false },
};

type Client = Awaited<ReturnType<typeof loadProfile>>["supabase"];

async function AttendanceTab({ supabase, id, name }: { supabase: Client; id: string; name: string }) {
  const [month, { data }] = await Promise.all([
    loadAthleteMonth(supabase, id, bogotaDate(new Date())),
    supabase.auth.getUser(),
  ]);
  return data.user ? <AthleteAttendance month={month} athlete={{ id, name }} userId={data.user.id} /> : null;
}

async function PersonalizedTab({ supabase, id, isActive }: { supabase: Client; id: string; isActive: boolean }) {
  const today = bogotaDate(new Date());
  const [summary, classes] = await Promise.all([
    loadPersonalizedSummary(supabase, id),
    loadPersonalizedClasses(supabase, { ...listRange(today), athleteId: id }),
  ]);
  return <ProfileClasses athleteId={id} summary={summary} classes={classes} today={today} isActive={isActive} />;
}

async function DocumentsTab({ supabase, id, status }: { supabase: Client; id: string; status: AthleteStatus }) {
  return (
    <PersonDocuments
      audience="athlete"
      personId={id}
      out={status === "retired"}
      items={await loadChecklist(supabase, "athlete", id)}
      deleteDocument={deletePersonDocumentAction}
      deleteAll={deleteDocumentsOfAction.bind(null, id)}
    />
  );
}

async function Profile({
  params,
  searchParams,
}: {
  params: ProfileParams;
  searchParams: ProfileSearchParams;
}) {
  const { profile, supabase } = await loadProfile(params);
  const tab = parseProfileTab(firstParam((await searchParams).tab));
  const [photoUrl, disciplines, groups, plan] = await Promise.all([
    signPhotoUrl(supabase, profile.photoPath),
    tab === "plan" ? listActiveDisciplines(supabase) : [],
    tab === "datos" || tab === "plan" ? listAthleteGroups(supabase, profile.id) : [],
    tab === "plan" ? loadAthletePlan(supabase, profile.id) : null,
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
      plan={plan}
      disciplines={disciplines}
      updateDetails={updateAthleteDetailsAction.bind(null, profile.id)}
      addEnrollment={addEnrollmentAction.bind(null, profile.id)}
      cancelScheduledChange={cancelScheduledLevelChangeAction.bind(null, profile.id)}
    >
      {tab === "pagos" ? (
        payments
      ) : tab === "asistencia" ? (
        <AttendanceTab supabase={supabase} id={profile.id} name={athleteDisplayName(profile)} />
      ) : tab === "personalizados" ? (
        <PersonalizedTab supabase={supabase} id={profile.id} isActive={profile.status === "active"} />
      ) : tab === "documentos" ? (
        <DocumentsTab supabase={supabase} id={profile.id} status={profile.status} />
      ) : null}
    </AthleteProfileView>
  );
}

/** "Admin · … · deportista perfil" (S8): tabs "Datos", "Plan y nivel", "Pagos" (P4b), "Asistencia", "Personalizados" and "Documentos". */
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
