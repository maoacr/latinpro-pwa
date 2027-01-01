import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { AthleteAttendance } from "@/components/attendance/athlete-attendance";
import { CoachAthleteProfileView, CoachAthleteSummary, DocumentsCard, MonthAttendance } from "@/components/coach-athletes/athlete-profile";
import type { AthleteMonth } from "@/lib/attendance/classes";
import { loadAthleteMonth } from "@/lib/attendance/data";
import { bogotaDate } from "@/lib/attendance/dates";
import { roleSession } from "@/lib/auth/role-session";
import { getCoachAthlete } from "@/lib/coach-athletes/data";
import { TAB_PARAM, parseCoachAthleteTab } from "@/lib/coach-athletes/paths";
import { listDeliveredDocuments } from "@/lib/documents/data";

/** Without her name: the title stays in the history of the browser. */
export const metadata: Metadata = {
  title: "Perfil",
  robots: { index: false },
};

type Client = Parameters<typeof loadAthleteMonth>[0];

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** Null when it cannot be read: the emergency and health data show all the same. */
async function orNull<Data>(reading: Promise<Data>): Promise<Data | null> {
  try {
    return await reading;
  } catch (error) {
    console.error(`coach athlete: ${error instanceof Error ? error.message : "unknown error"}`);
    return null;
  }
}

async function Month({ month }: { month: Promise<AthleteMonth | null> }) {
  return <MonthAttendance month={await month} />;
}

async function Documents({ client, athleteId }: { client: Client; athleteId: string }) {
  return <DocumentsCard documents={await orNull(listDeliveredDocuments(client, athleteId))} />;
}

async function Profile({ params, searchParams }: Props) {
  const session = await roleSession("coach", { redirectAway: true });
  if (!session) return null;
  const today = bogotaDate(new Date());
  const { id } = await params;
  const athlete = await getCoachAthlete(session.supabase, { athleteId: id, coachId: session.userId, today });
  if (!athlete) notFound();

  const tab = parseCoachAthleteTab((await searchParams)[TAB_PARAM]);
  return (
    <CoachAthleteProfileView athlete={athlete} tab={tab}>
      {tab === "asistencia" ? (
        <AthleteAttendance month={await loadAthleteMonth(session.supabase, athlete.id, today)} athlete={{ id: athlete.id, name: athlete.name }} userId={null} />
      ) : (
        <CoachAthleteSummary
          athlete={athlete}
          today={today}
          attendance={
            <Suspense fallback={<div className="h-7" />}>
              <Month month={orNull(loadAthleteMonth(session.supabase, athlete.id, today))} />
            </Suspense>
          }
          documents={
            <Suspense fallback={null}>
              <Documents client={session.supabase} athleteId={athlete.id} />
            </Suspense>
          }
        />
      )}
    </CoachAthleteProfileView>
  );
}

/** Coach "Perfil" of one of her athletes ("Entrenador · … · deportista perfil", ADR-0036). */
export default function CoachAthletePage(props: Props) {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <Profile {...props} />
    </Suspense>
  );
}
