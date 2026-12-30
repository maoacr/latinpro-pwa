import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { ClassDetail } from "@/components/personalized/class-detail";
import { bogotaDate } from "@/lib/attendance/dates";
import { ATHLETE_PERSONALIZED } from "@/lib/personalized/paths";
import { loadNoticeHours, loadPersonalizedClass } from "@/lib/personalized/data";
import { athleteSession } from "@/lib/plans/session";

import { cancelMyClassAction } from "../actions";

export const metadata: Metadata = {
  title: "Clase personalizada",
  robots: { index: false },
};

type Params = Promise<{ id: string }>;

async function Detail({ params }: { params: Params }) {
  const session = await athleteSession({ redirectAway: true });
  if (!session) return null;
  const { id } = await params;
  const [item, noticeHours] = await Promise.all([
    loadPersonalizedClass(session.supabase, id),
    loadNoticeHours(session.supabase),
  ]);
  if (!item) redirect(ATHLETE_PERSONALIZED.list);
  return (
    <ClassDetail
      item={item}
      reader="athlete"
      today={bogotaDate(new Date())}
      noticeHours={noticeHours}
      backHref={ATHLETE_PERSONALIZED.list}
      moveHref={ATHLETE_PERSONALIZED.move(item.id)}
      cancelAction={cancelMyClassAction.bind(null, item.id)}
    />
  );
}

/** One personalized class of hers ("Deportista · … · detalle"); one that is not hers goes to the list. */
export default function MyPersonalizedClassPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <Detail params={params} />
    </Suspense>
  );
}
