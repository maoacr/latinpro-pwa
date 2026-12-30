"use client";

import { AthleteListError } from "@/components/admin/athletes/athlete-list-states";

/** Designed "error carga" state: the classes could not be read. */
export default function CoachAttendanceError({ retry }: { error: unknown; retry: () => void }) {
  return <AthleteListError onRetry={retry} />;
}
