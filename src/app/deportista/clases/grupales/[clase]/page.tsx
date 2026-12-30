import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { GroupClassDetail } from "@/components/schedule/group-class-detail";
import { bogotaDate, mondayOf } from "@/lib/attendance/dates";
import { listAthleteGroups, loadMyCoachNames } from "@/lib/groups/groups";
import { loadExceptions, loadGroupChanges } from "@/lib/hours/data";
import { athleteSession } from "@/lib/plans/session";
import { findGroupClass } from "@/lib/schedule/agenda";
import { myClassesHref, parseClassKey, parseMyClasses } from "@/lib/schedule/my-classes";
import { MY_CLASSES_PATH } from "@/lib/schedule/paths";
import { lastMonday } from "@/lib/schedule/week";

export const metadata: Metadata = {
  title: "Clase de grupo",
  robots: { index: false },
};

type Props = {
  params: Promise<{ clase: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

async function Detail({ params, searchParams }: Props) {
  const session = await athleteSession({ redirectAway: true });
  if (!session) return null;
  const { supabase, userId } = session;
  const ref = parseClassKey((await params).clase);
  const today = bogotaDate(new Date());
  // The same weeks the calendar shows.
  if (!ref || mondayOf(ref.date) < mondayOf(today) || mondayOf(ref.date) > lastMonday(today)) redirect(MY_CLASSES_PATH);
  const [groups, changes, exceptions, coaches] = await Promise.all([
    listAthleteGroups(supabase, userId),
    loadGroupChanges(supabase, mondayOf(ref.date)),
    loadExceptions(supabase, null, ref.date),
    loadMyCoachNames(supabase),
  ]);
  const entry = findGroupClass({ groups, changes, exceptions, personalized: [] }, ref, today);
  if (!entry) redirect(MY_CLASSES_PATH);
  return (
    <GroupClassDetail
      entry={entry}
      coachName={coaches.get(ref.groupId) ?? null}
      today={today}
      backHref={myClassesHref(parseMyClasses(await searchParams, today))}
    />
  );
}

/** A class of one of her groups ("Deportista · … · clase detalle"); one that is not hers goes to the list. */
export default function MyGroupClassPage(props: Props) {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <Detail {...props} />
    </Suspense>
  );
}
