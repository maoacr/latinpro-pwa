import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { ProfileScreenTitle } from "@/components/admin/athletes/athlete-profile";
import { ReactivateCoachForm } from "@/components/admin/coaches/coach-leave-forms";
import { getCoach } from "@/lib/coaches/manage-coach";
import { coachPath } from "@/lib/coaches/schema";
import { createClient } from "@/lib/supabase/server";

import { reactivateCoachAction } from "../../actions";

export const metadata: Metadata = {
  title: "Reactivar entrenador",
  robots: { index: false },
};

type Params = Promise<{ id: string }>;

async function ReactivateCoach({ params }: { params: Params }) {
  await io();
  const { id } = await params;
  const coach = await getCoach(await createClient(), id);
  if (!coach) notFound();
  if (coach.status === "active") redirect(coachPath(coach.id));

  return (
    <div className="flex flex-col gap-6">
      <ProfileScreenTitle title="Reactivar entrenador" />
      <ReactivateCoachForm
        coachId={coach.id}
        name={`${coach.firstName} ${coach.firstSurname}`}
        reason={coach.reason}
        action={reactivateCoachAction.bind(null, coach.id)}
      />
    </div>
  );
}

/** Brings a coach back (ADR-0036, L80). */
export default function ReactivateCoachPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <ReactivateCoach params={params} />
    </Suspense>
  );
}
