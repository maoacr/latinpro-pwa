import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { ProfileScreenTitle } from "@/components/admin/athletes/athlete-profile";
import { COACH_WORDS, HoursExceptions } from "@/components/admin/hours/hours-exceptions";
import { WeeklyHoursForm } from "@/components/admin/hours/weekly-hours-form";
import { deleteExceptionAction, saveExceptionAction, saveWeeklyHoursAction } from "@/app/admin/horarios/hours-actions";
import { bogotaDate } from "@/lib/attendance/dates";
import { getCoach } from "@/lib/coaches/manage-coach";
import { loadExceptions, loadWeeklyHours } from "@/lib/hours/data";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Horario del entrenador",
  robots: { index: false },
};

type Params = Promise<{ id: string }>;

async function CoachHours({ params }: { params: Params }) {
  await io();
  const { id } = await params;
  const supabase = await createClient();
  const coach = await getCoach(supabase, id);
  if (!coach) notFound();
  const today = bogotaDate(new Date());
  const [hours, exceptions] = await Promise.all([
    loadWeeklyHours(supabase, coach.id),
    loadExceptions(supabase, coach.id, today),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <ProfileScreenTitle
        title={`${coach.firstName} ${coach.firstSurname}`}
        subtitle="Horas en las que da clases personalizadas. Las de sus grupos se descuentan solas."
      />
      <WeeklyHoursForm
        hours={hours}
        title="Semana habitual"
        intro="Solo cuentan las horas en que la academia abre."
        closedLabel="No da clases"
        allowEmpty
        action={saveWeeklyHoursAction.bind(null, coach.id)}
      />
      <HoursExceptions
        owner={coach.id}
        words={COACH_WORDS}
        exceptions={exceptions}
        today={today}
        save={saveExceptionAction.bind(null, coach.id)}
        remove={deleteExceptionAction}
      />
    </div>
  );
}

/** Admin: when a coach takes personalized classes (ADR-0038). */
export default function CoachHoursPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <CoachHours params={params} />
    </Suspense>
  );
}
