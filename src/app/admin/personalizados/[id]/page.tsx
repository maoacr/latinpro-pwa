import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { DetailLoading } from "@/components/loading/screens";
import { ClassDetail } from "@/components/personalized/class-detail";
import { bogotaDate } from "@/lib/attendance/dates";
import { ADMIN_PERSONALIZED } from "@/lib/personalized/paths";
import { loadClassCoaches, loadPersonalizedClass } from "@/lib/personalized/data";
import { createClient } from "@/lib/supabase/server";

import { assignCoachAction, cancelClassAction, markClassAction } from "../actions";

export const metadata: Metadata = {
  title: "Clase personalizada",
  robots: { index: false },
};

type Params = Promise<{ id: string }>;

async function Detail({ params }: { params: Params }) {
  await io();
  const { id } = await params;
  const supabase = await createClient();
  const [item, coaches] = await Promise.all([loadPersonalizedClass(supabase, id), loadClassCoaches(supabase, id)]);
  if (!item) notFound();
  const today = bogotaDate(new Date());
  const canMark = item.status === "scheduled" && item.date <= today;
  // Once it is marked it keeps its coach, but one that had nobody can still say who gave it.
  const canAssign = item.status === "scheduled" && (item.attendance === null || item.coachId === null);
  return (
    <ClassDetail
      item={item}
      reader="admin"
      today={today}
      backHref={ADMIN_PERSONALIZED.list}
      moveHref={ADMIN_PERSONALIZED.move(item.id)}
      cancelAction={cancelClassAction.bind(null, item.id)}
      markAction={canMark ? markClassAction.bind(null, item.id) : undefined}
      coaches={canAssign ? coaches : undefined}
      assignAction={canAssign ? assignCoachAction.bind(null, item.id) : undefined}
    />
  );
}

/** One personalized class for an admin: assign its coach, move it, cancel it with a reason, or mark it. */
export default function PersonalizedClassPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<DetailLoading assign />}>
      <Detail params={params} />
    </Suspense>
  );
}
