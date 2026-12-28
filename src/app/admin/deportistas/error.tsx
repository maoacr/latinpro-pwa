"use client";

import { AthleteListError } from "@/components/admin/athletes/athlete-list-states";

/** "Admin · … · deportistas error carga": the list could not be read. */
export default function AthletesError({ retry }: { error: unknown; retry: () => void }) {
  return <AthleteListError onRetry={retry} />;
}
