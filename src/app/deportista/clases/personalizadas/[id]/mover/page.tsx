import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { MoveClass } from "@/components/personalized/move-class";
import { bogotaDate } from "@/lib/attendance/dates";
import { ATHLETE_PERSONALIZED } from "@/lib/personalized/paths";
import { loadBookableHours, loadPersonalizedClass } from "@/lib/personalized/data";
import { athleteSession } from "@/lib/plans/session";

import { moveMyClassAction } from "../../actions";

export const metadata: Metadata = {
  title: "Mover clase",
  robots: { index: false },
};

type Params = Promise<{ id: string }>;

async function Move({ params }: { params: Params }) {
  const session = await athleteSession({ redirectAway: true });
  if (!session) return null;
  const { id } = await params;
  const item = await loadPersonalizedClass(session.supabase, id);
  if (!item) redirect(ATHLETE_PERSONALIZED.list);
  if (!item.canChange) redirect(ATHLETE_PERSONALIZED.detail(item.id));
  return (
    <MoveClass
      item={item}
      hours={await loadBookableHours(session.supabase, { classId: item.id })}
      today={bogotaDate(new Date())}
      action={moveMyClassAction.bind(null, item.id)}
      detailHref={ATHLETE_PERSONALIZED.detail(item.id)}
    />
  );
}

/** Athlete "Mover clase": applies at once, up to 24 hours before (L75). */
export default function MoveMyClassPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <Move params={params} />
    </Suspense>
  );
}
