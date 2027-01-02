import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { BookingLoading } from "@/components/loading/screens";
import { MoveClass } from "@/components/personalized/move-class";
import { bogotaDate } from "@/lib/attendance/dates";
import { ADMIN_PERSONALIZED } from "@/lib/personalized/paths";
import { loadBookingCalendar, loadPersonalizedClass } from "@/lib/personalized/data";
import { createClient } from "@/lib/supabase/server";

import { moveClassAction } from "../../actions";

export const metadata: Metadata = {
  title: "Mover clase",
  robots: { index: false },
};

type Params = Promise<{ id: string }>;

async function Move({ params }: { params: Params }) {
  await io();
  const { id } = await params;
  const supabase = await createClient();
  const item = await loadPersonalizedClass(supabase, id);
  if (!item) notFound();
  if (!item.canChange) redirect(ADMIN_PERSONALIZED.detail(item.id));
  return (
    <MoveClass
      item={item}
      calendar={await loadBookingCalendar(supabase, { athleteId: item.athleteId, classId: item.id })}
      reader="admin"
      today={bogotaDate(new Date())}
      action={moveClassAction.bind(null, item.id)}
      detailHref={ADMIN_PERSONALIZED.detail(item.id)}
    />
  );
}

/** Admin "Mover clase": another day or hour for a booked class. */
export default function MoveClassPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<BookingLoading />}>
      <Move params={params} />
    </Suspense>
  );
}
