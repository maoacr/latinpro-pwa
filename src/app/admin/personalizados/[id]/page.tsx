import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { ClassDetail } from "@/components/personalized/class-detail";
import { bogotaDate } from "@/lib/attendance/dates";
import { ADMIN_PERSONALIZED } from "@/lib/personalized/paths";
import { loadNoticeHours, loadPersonalizedClass } from "@/lib/personalized/data";
import { createClient } from "@/lib/supabase/server";

import { cancelClassAction, markClassAction } from "../actions";

export const metadata: Metadata = {
  title: "Clase personalizada",
  robots: { index: false },
};

type Params = Promise<{ id: string }>;

async function Detail({ params }: { params: Params }) {
  await io();
  const { id } = await params;
  const supabase = await createClient();
  const [item, noticeHours] = await Promise.all([loadPersonalizedClass(supabase, id), loadNoticeHours(supabase)]);
  if (!item) notFound();
  const today = bogotaDate(new Date());
  const canMark = item.status === "scheduled" && item.date <= today;
  return (
    <ClassDetail
      item={item}
      reader="admin"
      today={today}
      noticeHours={noticeHours}
      backHref={ADMIN_PERSONALIZED.list}
      moveHref={ADMIN_PERSONALIZED.move(item.id)}
      cancelAction={cancelClassAction.bind(null, item.id)}
      markAction={canMark ? markClassAction.bind(null, item.id) : undefined}
    />
  );
}

/** One personalized class for an admin: move it, cancel it with a reason, or mark it. */
export default function PersonalizedClassPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <Detail params={params} />
    </Suspense>
  );
}
