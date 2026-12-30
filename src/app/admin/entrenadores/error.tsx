"use client";

import { AthleteListError } from "@/components/admin/athletes/athlete-list-states";

/** "Admin · … · entrenadores error carga": the list could not be read. */
export default function CoachesError({ retry }: { error: unknown; retry: () => void }) {
  return <AthleteListError onRetry={retry} />;
}
