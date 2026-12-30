"use client";

import { AthleteListError } from "@/components/admin/athletes/athlete-list-states";

/** "Admin · … · horarios error carga": the groups could not be read. */
export default function SchedulesError({ retry }: { error: unknown; retry: () => void }) {
  return <AthleteListError onRetry={retry} />;
}
