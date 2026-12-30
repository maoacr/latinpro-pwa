"use client";

import { AthleteListError } from "@/components/admin/athletes/athlete-list-states";

/** Designed "error carga" state of "Inicio" and of the screens of this area without their own. */
export default function AreaError({ retry }: { error: unknown; retry: () => void }) {
  return <AthleteListError onRetry={retry} />;
}
