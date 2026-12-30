import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { ClassDetail } from "@/components/personalized/class-detail";
import { loadCoachDays } from "@/lib/attendance/data";
import { addDays, bogotaDate } from "@/lib/attendance/dates";
import { roleSession } from "@/lib/auth/role-session";
import { AGENDA_PATH } from "@/lib/groups/schema";
import { loadPersonalizedClass } from "@/lib/personalized/data";

import { markMyClassAction } from "../actions";

export const metadata: Metadata = {
  title: "Clase personalizada",
  robots: { index: false },
};

type Params = Promise<{ id: string }>;

async function Detail({ params }: { params: Params }) {
  const session = await roleSession("coach", { redirectAway: true });
  if (!session) return null;
  const { id } = await params;
  const [item, coachDays] = await Promise.all([
    loadPersonalizedClass(session.supabase, id),
    loadCoachDays(session.supabase),
  ]);
  if (!item) redirect(AGENDA_PATH);
  const today = bogotaDate(new Date());
  const canMark = item.status === "scheduled" && item.date <= today && item.date > addDays(today, -coachDays);
  return (
    <ClassDetail
      item={item}
      reader="coach"
      today={today}
      backHref={AGENDA_PATH}
      markAction={canMark ? markMyClassAction.bind(null, item.id) : undefined}
    />
  );
}

/** One personalized class of a coach, to see it and mark it; one that is not hers goes to her agenda. */
export default function CoachPersonalizedClassPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <Detail params={params} />
    </Suspense>
  );
}
