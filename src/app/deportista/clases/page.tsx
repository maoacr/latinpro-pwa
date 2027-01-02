import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { AthleteClasses } from "@/components/schedule/athlete-classes";
import { bogotaDate, mondayOf } from "@/lib/attendance/dates";
import { listAthleteGroups } from "@/lib/groups/groups";
import { loadExceptions, loadGroupChanges } from "@/lib/hours/data";
import { listRange } from "@/lib/personalized/classes";
import { loadPersonalizedClasses, loadPersonalizedSummary } from "@/lib/personalized/data";
import { athleteData } from "@/lib/plans/session";
import { weekAgenda } from "@/lib/schedule/agenda";
import { parseMyClasses } from "@/lib/schedule/my-classes";

import { MyClassesLoading } from "./skeleton";

export const metadata: Metadata = {
  title: "Mis clases",
  robots: { index: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function Classes({ searchParams }: { searchParams: SearchParams }) {
  await io();
  const today = bogotaDate(new Date());
  const view = parseMyClasses(await searchParams, today);
  const thisMonday = mondayOf(today);
  const [groups, changes, exceptions, personalized, summary] = await athleteData(({ supabase, userId }) =>
    Promise.all([
      listAthleteGroups(supabase, userId),
      loadGroupChanges(supabase, thisMonday),
      loadExceptions(supabase, null, thisMonday),
      loadPersonalizedClasses(supabase, { from: thisMonday, to: listRange(today).to }),
      loadPersonalizedSummary(supabase),
    ]),
  );
  return (
    <AthleteClasses
      view={view}
      days={weekAgenda({ groups, changes, exceptions, personalized }, view)}
      changes={changes}
      personalized={personalized}
      toBook={summary.bookable}
    />
  );
}

/**
 * Athlete "Mis clases" ("Deportista · … · mis clases"): the classes of her groups, what changed
 * and her personalized ones. `?vista=semana` shows a week (`?semana=`, `?dia=`) and
 * `?ver=grupales|personalizadas` one kind of class.
 */
export default function ClassesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<MyClassesLoading />}>
      <Classes searchParams={searchParams} />
    </Suspense>
  );
}
