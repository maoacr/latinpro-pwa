import { cn } from "cn";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { note } from "@/components/admin/athletes/styles";
import { BookingLoading } from "@/components/loading/screens";
import { HourPicker } from "@/components/personalized/hour-picker";
import { bogotaDate } from "@/lib/attendance/dates";
import { creditsLabel } from "@/lib/personalized/classes";
import { ATHLETE_PERSONALIZED } from "@/lib/personalized/paths";
import { loadBookingCalendar } from "@/lib/personalized/data";
import { athleteData } from "@/lib/plans/session";

import { bookClassAction } from "../actions";

export const metadata: Metadata = {
  title: "Agendar clase",
  robots: { index: false },
};

async function Book() {
  const calendar = await athleteData(({ supabase }) => loadBookingCalendar(supabase));
  const credits = creditsLabel(calendar);
  if (!credits) redirect(ATHLETE_PERSONALIZED.list);
  return (
    <div className="flex flex-col gap-section">
      <p role="note" className={cn(note, "m-0")}>
        {`Puedes agendar ${credits}. Escoge el día y la hora; la academia te asigna el entrenador. Cada clase dura ${calendar.classMinutes === 60 ? "1 hora" : `${calendar.classMinutes} minutos`}.`}
      </p>
      <HourPicker
        calendar={calendar}
        reader="athlete"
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

/** Athlete "Agendar clase": she picks the day and the hour, and the academy assigns the coach (ADR-0038, L109). */
export default function BookClassPage() {
  return (
    <Suspense fallback={<BookingLoading />}>
      <Book />
    </Suspense>
  );
}
