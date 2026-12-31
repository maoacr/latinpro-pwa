"use client";

import { AthleteListError } from "@/components/admin/athletes/athlete-list-states";

/** Designed "error carga" state: the athletes could not be read. */
export default function CoachAthletesError({ retry }: { error: unknown; retry: () => void }) {
  return <AthleteListError onRetry={retry} />;
}
