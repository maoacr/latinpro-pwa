"use client";

import { AthleteListError } from "@/components/admin/athletes/athlete-list-states";

/** "error carga" of "Documentos": the list could not be read. */
export default function DocumentsError({ retry }: { error: unknown; retry: () => void }) {
  return <AthleteListError onRetry={retry} />;
}
