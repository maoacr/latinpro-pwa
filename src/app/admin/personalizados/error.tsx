"use client";

import { AthleteListError } from "@/components/admin/athletes/athlete-list-states";

/** "Admin · … · personalizados error carga": the classes could not be read. */
export default function PersonalizedClassesError({ retry }: { error: unknown; retry: () => void }) {
  return <AthleteListError onRetry={retry} />;
}
