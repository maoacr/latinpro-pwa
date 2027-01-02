import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { DetailLoading } from "@/components/loading/screens";
import { ClassDetail } from "@/components/personalized/class-detail";
import { bogotaDate } from "@/lib/attendance/dates";
import { ATHLETE_PERSONALIZED } from "@/lib/personalized/paths";
import { loadPersonalizedClass } from "@/lib/personalized/data";
import { athleteData } from "@/lib/plans/session";

import { cancelMyClassAction } from "../actions";

export const metadata: Metadata = {
  title: "Clase personalizada",
  robots: { index: false },
};

type Params = Promise<{ id: string }>;

async function Detail({ params }: { params: Params }) {
  const { id } = await params;
  const item = await athleteData(({ supabase }) => loadPersonalizedClass(supabase, id));
  if (!item) redirect(ATHLETE_PERSONALIZED.list);
  return (
    <ClassDetail
      item={item}
      reader="athlete"
      today={bogotaDate(new Date())}
      backHref={ATHLETE_PERSONALIZED.list}
      moveHref={ATHLETE_PERSONALIZED.move(item.id)}
      cancelAction={cancelMyClassAction.bind(null, item.id)}
    />
  );
}

/** One personalized class of hers ("Deportista · … · detalle"); one that is not hers goes to the list. */
export default function MyPersonalizedClassPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<DetailLoading />}>
      <Detail params={params} />
    </Suspense>
  );
}
