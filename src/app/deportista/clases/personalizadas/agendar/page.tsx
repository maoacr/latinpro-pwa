import { cn } from "cn";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { note } from "@/components/admin/athletes/styles";
import { HourPicker } from "@/components/personalized/hour-picker";
import { bogotaDate } from "@/lib/attendance/dates";
import { creditsLabel } from "@/lib/personalized/classes";
import { ATHLETE_PERSONALIZED } from "@/lib/personalized/paths";
import { loadBookableHours } from "@/lib/personalized/data";
import { athleteSession } from "@/lib/plans/session";

import { bookClassAction } from "../actions";

export const metadata: Metadata = {
  title: "Agendar clase",
  robots: { index: false },
};

async function Book() {
  const session = await athleteSession({ redirectAway: true });
  if (!session) return null;
  const hours = await loadBookableHours(session.supabase);
  const credits = creditsLabel(hours.months);
  if (!credits) redirect(ATHLETE_PERSONALIZED.list);
  return (
    <div className="flex flex-col gap-6">
      <p role="note" className={cn(note, "m-0")}>
        {`Puedes agendar ${credits}. Cada clase dura ${hours.classMinutes === 60 ? "1 hora" : `${hours.classMinutes} minutos`}.`}
      </p>
      <HourPicker
        hours={hours}
        today={bogotaDate(new Date())}
        submitLabel="Agendar clase"
        success="Clase agendada"
        action={bookClassAction}
        cancelHref={ATHLETE_PERSONALIZED.list}
        doneHref={ATHLETE_PERSONALIZED.list}
      />
    </div>
  );
}

/** Athlete "Agendar clase": she picks the coach and the hour (ADR-0038). */
export default function BookClassPage() {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <Book />
    </Suspense>
  );
}
