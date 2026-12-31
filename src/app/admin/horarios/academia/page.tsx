import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { ACADEMY_WORDS, Holidays, HoursExceptions } from "@/components/admin/hours/hours-exceptions";
import { Makeups } from "@/components/admin/hours/makeups";
import { WeeklyHoursForm } from "@/components/admin/hours/weekly-hours-form";
import { bogotaDate } from "@/lib/attendance/dates";
import { loadExceptions, loadGroupChanges, loadWeeklyHours } from "@/lib/hours/data";
import { upcomingHolidays } from "@/lib/hours/holidays";
import { closesDay } from "@/lib/hours/hours";
import { createClient } from "@/lib/supabase/server";

import {
  deleteExceptionAction,
  saveExceptionAction,
  saveWeeklyHoursAction,
  scheduleMakeupAction,
} from "../hours-actions";

export const metadata: Metadata = {
  title: "Horario de la academia",
  robots: { index: false },
};

/** How far ahead the holidays are offered. */
const HOLIDAY_DAYS = 90;

async function AcademyHours() {
  await io();
  const today = bogotaDate(new Date());
  const supabase = await createClient();
  const [hours, exceptions, changes] = await Promise.all([
    loadWeeklyHours(supabase, null),
    loadExceptions(supabase, null, today),
    loadGroupChanges(supabase, today),
  ]);
  const save = saveExceptionAction.bind(null, null);

  return (
    <div className="flex flex-col gap-6">
      <Makeups changes={changes} today={today} action={scheduleMakeupAction} />
      <HoursExceptions
        owner={null}
        words={ACADEMY_WORDS}
        exceptions={exceptions}
        today={today}
        save={save}
        remove={deleteExceptionAction}
      />
      <Holidays
        holidays={upcomingHolidays(today, HOLIDAY_DAYS).map((holiday) => ({
          ...holiday,
          closed: closesDay(exceptions, holiday.date),
        }))}
        save={save}
      />
      <WeeklyHoursForm
        hours={hours}
        title="Horario general"
        intro="Los grupos, las clases personalizadas y los entrenadores siguen estas horas. Quien tenga horas propias las conserva."
        closedLabel="Cerrado"
        action={saveWeeklyHoursAction.bind(null, null)}
      />
    </div>
  );
}

/** Admin "Horario de la academia" (ADR-0038): usual week, closures, holidays and make-ups. */
export default function AcademyHoursPage() {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <AcademyHours />
    </Suspense>
  );
}
