import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { unlockAccountAction } from "@/app/admin/configuracion/cuentas/actions";
import {
  addEnrollmentAction,
  cancelGuardianChangeAction,
  cancelScheduledLevelChangeAction,
  updateAthleteDetailsAction,
} from "@/app/admin/deportistas/actions";
import { AthleteProfileView } from "@/components/admin/athletes/athlete-profile";
import { AthleteRecordCards } from "@/components/admin/athletes/athlete-record";
import { AthleteTerms } from "@/components/admin/athletes/athlete-terms";
import { listActiveDisciplines } from "@/lib/athletes/list";
import { confirmManualPaymentAction, createFirstMonthChargeAction } from "@/app/admin/pagos/actions";
import { AthleteAttendance } from "@/components/attendance/athlete-attendance";
import { ImageUseCard } from "@/components/image-use/image-use-card";
import { HealthCard } from "@/components/coach-athletes/health-card";
import { ProfileLoading } from "@/components/loading/screens";
import { ProfileClasses } from "@/components/personalized/profile-classes";
import { PaymentsTab } from "@/components/admin/athletes/payments-tab";
import { deleteDocumentsOfAction, deletePersonDocumentAction } from "@/app/admin/documentos/actions";
import { PersonDocuments } from "@/components/documents/person-documents";
import { type ProfileTab, athleteProfilePath, parseProfileTab } from "@/lib/athletes/filters";
import { loadAthleteMonth } from "@/lib/attendance/data";
import { bogotaDate } from "@/lib/attendance/dates";
import { type AthleteProfile, athleteDisplayName, getAthleteProfile } from "@/lib/athletes/profile";
import { loadAccountLock } from "@/lib/auth/account-locks-data";
import { type RoleSession, roleData } from "@/lib/auth/role-session";
import { UUID } from "@/lib/athletes/schema";
import { canChangeMainGuardian, loadAcceptances, loadAthleteHealth, loadAthleteRecord } from "@/lib/athletes/record";
import { loadChecklist } from "@/lib/documents/data";
import type { ImageStatus } from "@/lib/image-use/answer";
import { loadImageStatus, loadImageUse } from "@/lib/image-use/data";
import { listAthleteGroups } from "@/lib/groups/groups";
import { manualPaymentTarget } from "@/lib/payments/admin";
import { listRange } from "@/lib/personalized/classes";
import { loadPersonalizedClasses, loadPersonalizedSummary } from "@/lib/personalized/data";
import { hasPlanInForce, loadProfilePayments } from "@/lib/payments/admin-data";
import { loadPaymentSettings } from "@/lib/payments/athlete-data";
import { bogotaMonth } from "@/lib/payments/month";
import { signPhotoUrl } from "@/lib/photos/store";
import { loadAthletePlan } from "@/lib/plans/data";

import { type ProfileParams, type ProfileSearchParams, firstParam } from "./load";

export const metadata: Metadata = {
  title: "Perfil",
  robots: { index: false },
};

type Client = RoleSession["supabase"];

/** A read whose answer may not be used: the page can end in "not found" or in the login before. */
function started<Data>(read: Promise<Data>): Promise<Data> {
  read.catch(() => {});
  return read;
}

/** Payments of the tab, and whether the first month can be charged by hand. */
async function loadPaymentsTab(supabase: Client, id: string) {
  const month = bogotaMonth();
  const [rows, settings, planInForce] = await Promise.all([
    loadProfilePayments(supabase, id),
    loadPaymentSettings(supabase),
    hasPlanInForce(supabase, id, month),
  ]);
  return { month, rows, dueDays: settings.dueDays, canCharge: !planInForce && !rows.some((row) => row.period <= month) };
}

/** What each tab reads. Nothing but the id of the athlete is needed: it does not wait for her profile. */
const TAB_READS = {
  datos: loadAthleteRecord,
  plan: (supabase: Client, id: string) => Promise.all([loadAthletePlan(supabase, id), listActiveDisciplines(supabase)]),
  pagos: loadPaymentsTab,
  asistencia: (supabase: Client, id: string) => loadAthleteMonth(supabase, id, bogotaDate(new Date())),
  personalizados: (supabase: Client, id: string) =>
    Promise.all([
      loadPersonalizedSummary(supabase, id),
      loadPersonalizedClasses(supabase, { ...listRange(bogotaDate(new Date())), athleteId: id }),
    ]),
  documentos: (supabase: Client, id: string) => loadChecklist(supabase, "athlete", id),
  salud: loadAthleteHealth,
  terminos: (supabase: Client, id: string) => Promise.all([loadAcceptances(supabase, id), loadImageUse(supabase, id)]),
} satisfies Record<ProfileTab, (supabase: Client, id: string) => Promise<unknown>>;

type TabData<Tab extends ProfileTab> = Awaited<ReturnType<(typeof TAB_READS)[Tab]>>;

type TabProps = { profile: AthleteProfile; permission: ImageStatus | null; userId: string };

/** The content of each tab; "plan" is part of the view. */
const TAB_CONTENT: { [Tab in ProfileTab]: (data: TabData<Tab>, props: TabProps) => React.ReactNode } = {
  datos: (record, { profile }) => {
    const today = bogotaDate(new Date());
    return (
      <AthleteRecordCards
        record={record}
        id={profile.id}
        name={athleteDisplayName(profile)}
        isMinor={profile.isMinor}
        canChangeGuardian={canChangeMainGuardian(record, profile, today)}
        cancelChange={cancelGuardianChangeAction.bind(null, profile.id)}
        today={today}
      />
    );
  },
  plan: () => null,
  pagos: ({ month, rows, dueDays, canCharge }, { profile }) => {
    const target = manualPaymentTarget(rows);
    return (
      <PaymentsTab
        payments={rows}
        dueDays={dueDays}
        returnHref={athleteProfilePath(profile.id, "pagos")}
        manualAction={target ? confirmManualPaymentAction.bind(null, target.id) : null}
        firstMonth={
          canCharge && profile.status === "active"
            ? { period: month, action: createFirstMonthChargeAction.bind(null, profile.id) }
            : null
        }
      />
    );
  },
  asistencia: (month, { profile, userId }) => (
    <AthleteAttendance month={month} athlete={{ id: profile.id, name: athleteDisplayName(profile) }} userId={userId} />
  ),
  personalizados: ([summary, classes], { profile }) => (
    <ProfileClasses
      athleteId={profile.id}
      summary={summary}
      classes={classes}
      today={bogotaDate(new Date())}
      isActive={profile.status === "active"}
    />
  ),
  documentos: (items, { profile, permission }) => (
    <PersonDocuments
      audience="athlete"
      personId={profile.id}
      out={profile.status === "retired"}
      items={items}
      permission={permission}
      deleteDocument={deletePersonDocumentAction}
      deleteAll={deleteDocumentsOfAction.bind(null, profile.id)}
    />
  ),
  salud: (health) => <HealthCard health={health} today={bogotaDate(new Date())} />,
  terminos: ([rows, use]) => (
    <>
      <ImageUseCard audience="admin" use={use} />
      <AthleteTerms rows={rows} />
    </>
  ),
};

async function readTab<Tab extends ProfileTab>(tab: Tab, supabase: Client, id: string) {
  const data = (await TAB_READS[tab](supabase, id)) as TabData<Tab>;
  const [plan, disciplines] = tab === "plan" ? (data as TabData<"plan">) : [null, []];
  return { content: (props: TabProps) => TAB_CONTENT[tab](data, props), plan, disciplines };
}

/** Everything the page shows, asked for at once. */
async function readProfilePage({ supabase, userId }: RoleSession, id: string, tab: ProfileTab) {
  const groups = started(tab === "datos" || tab === "plan" ? listAthleteGroups(supabase, id) : Promise.resolve([]));
  const permission = started(loadImageStatus(supabase, id));
  const lock = started(loadAccountLock(supabase, id));
  const tabRead = started(readTab(tab, supabase, id));
  const profile = await getAthleteProfile(supabase, id);
  if (!profile) return null;
  const [photoUrl, ...rest] = await Promise.all([
    // Its address needs the path, which comes with the profile.
    signPhotoUrl(supabase, profile.photoPath),
    groups,
    permission,
    profile.status === "active" ? lock : null,
    tabRead,
  ]);
  const [herGroups, answer, herLock, read] = rest;
  return { profile, userId, photoUrl, groups: herGroups, permission: answer, lock: herLock, ...read };
}

async function Profile({
  params,
  searchParams,
}: {
  params: ProfileParams;
  searchParams: ProfileSearchParams;
}) {
  const [{ id }, search] = await Promise.all([params, searchParams]);
  const tab = parseProfileTab(firstParam(search.tab));
  const data = UUID.test(id) ? await roleData("admin", (session) => readProfilePage(session, id, tab)) : null;
  if (!data) notFound();
  const { profile, permission, content, userId, photoUrl, lock, groups, plan, disciplines } = data;
  const children = content({ profile, permission, userId });
  return (
    <AthleteProfileView
      profile={profile}
      name={athleteDisplayName(profile)}
      photoUrl={photoUrl}
      canPublish={permission?.answer === "yes"}
      lock={lock}
      unlockAction={unlockAccountAction.bind(null, profile.id)}
      record={tab === "datos" ? children : null}
      tab={tab}
      groups={groups}
      plan={plan}
      disciplines={disciplines}
      updateDetails={updateAthleteDetailsAction.bind(null, profile.id)}
      addEnrollment={addEnrollmentAction.bind(null, profile.id)}
      cancelScheduledChange={cancelScheduledLevelChangeAction.bind(null, profile.id)}
    >
      {tab === "datos" ? null : children}
    </AthleteProfileView>
  );
}

/** "Admin · … · deportista perfil" (S8), with a tab for each part of the record of the athlete. */
export default function AthleteProfilePage({
  params,
  searchParams,
}: {
  params: ProfileParams;
  searchParams: ProfileSearchParams;
}) {
  return (
    <Suspense fallback={<ProfileLoading />}>
      <Profile params={params} searchParams={searchParams} />
    </Suspense>
  );
}
