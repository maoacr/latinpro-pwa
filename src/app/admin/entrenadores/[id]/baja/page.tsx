import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { ProfileScreenTitle } from "@/components/admin/athletes/athlete-profile";
import { RetireCoachForm } from "@/components/admin/coaches/coach-leave-forms";
import { getCoach } from "@/lib/coaches/manage-coach";
import { coachPath } from "@/lib/coaches/schema";
import { listActiveCoaches, listSchedule } from "@/lib/groups/groups";
import { createClient } from "@/lib/supabase/server";

import { retireCoachAction } from "../../actions";

export const metadata: Metadata = {
  title: "Dar de baja",
  robots: { index: false },
};

type Params = Promise<{ id: string }>;

async function RetireCoach({ params }: { params: Params }) {
  await io();
  const { id } = await params;
  const supabase = await createClient();
  const coach = await getCoach(supabase, id);
  if (!coach) notFound();
  if (coach.status === "retired") redirect(coachPath(coach.id));
  const [groups, coaches] = await Promise.all([
    listSchedule(supabase, { coachId: coach.id }),
    listActiveCoaches(supabase),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <ProfileScreenTitle title="Dar de baja" />
      <RetireCoachForm
        coachId={coach.id}
        name={`${coach.firstName} ${coach.firstSurname}`}
        groups={groups}
        coaches={coaches.filter((other) => other.id !== coach.id)}
        action={retireCoachAction.bind(null, coach.id)}
      />
    </div>
  );
}

/** "Admin · … · entrenador dar de baja" (ADR-0036, L80). */
export default function RetireCoachPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <RetireCoach params={params} />
    </Suspense>
  );
}
