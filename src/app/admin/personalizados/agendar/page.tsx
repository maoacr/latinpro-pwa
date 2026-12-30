import { cn } from "cn";
import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { note, secondaryButton } from "@/components/admin/athletes/styles";
import { AthletePicker } from "@/components/personalized/athlete-picker";
import { HourPicker } from "@/components/personalized/hour-picker";
import { bogotaDate } from "@/lib/attendance/dates";
import { creditsLabel } from "@/lib/personalized/classes";
import { ADMIN_PERSONALIZED, ATHLETE_PARAM } from "@/lib/personalized/paths";
import { listAthletesWithCredits, loadBookableHours } from "@/lib/personalized/data";
import { createClient } from "@/lib/supabase/server";

import { bookForAthleteAction } from "../actions";

export const metadata: Metadata = {
  title: "Agendar clase",
  robots: { index: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** "Admin · … · agendar" / "sin creditos": what the credits come from. */
const CREDITS_NOTE = "Solo se pueden agendar las clases personalizadas de un pago confirmado.";

async function Book({ searchParams }: { searchParams: SearchParams }) {
  await io();
  const asked = (await searchParams)[ATHLETE_PARAM];
  const supabase = await createClient();
  const athletes = await listAthletesWithCredits(supabase);
  const athlete = athletes.find(({ id }) => id === asked);
  const hours = athlete ? await loadBookableHours(supabase, { athleteId: athlete.id }) : null;

  return (
    <div className="flex flex-col gap-6">
      <AthletePicker athletes={athletes} value={athlete?.id ?? ""} />
      {asked && !athlete ? (
        <p role="note" className={cn(note, "m-0")}>
          Esa deportista no tiene clases personalizadas por agendar. {CREDITS_NOTE}
        </p>
      ) : null}
      {athlete && hours ? (
        <>
          <p role="note" className={cn(note, "m-0")}>
            {`Puede agendar ${creditsLabel(hours.months)}.`}
          </p>
          <HourPicker
            key={athlete.id}
            hours={hours}
            today={bogotaDate(new Date())}
            submitLabel="Agendar clase"
            success="Clase agendada"
            action={bookForAthleteAction.bind(null, athlete.id)}
            cancelHref={ADMIN_PERSONALIZED.list}
            doneHref={ADMIN_PERSONALIZED.list}
          />
        </>
      ) : (
        <>
          {asked ? null : (
            <p role="note" className={cn(note, "m-0")}>
              {athletes.length ? CREDITS_NOTE : `Ninguna deportista tiene clases por agendar. ${CREDITS_NOTE}`}
            </p>
          )}
          <div className="flex">
            <Link href={ADMIN_PERSONALIZED.list} className={cn(secondaryButton, "w-full md:w-auto")}>
              Volver
            </Link>
          </div>
        </>
      )}
    </div>
  );
}

/** Admin "Agendar clase" for an athlete: `?deportista={id}` (ADR-0038). */
export default function BookForAthletePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <Book searchParams={searchParams} />
    </Suspense>
  );
}
