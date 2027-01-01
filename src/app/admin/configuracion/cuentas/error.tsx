"use client";

import { AthleteListError } from "@/components/admin/athletes/athlete-list-states";

/** The accounts could not be read: the designed "error carga" of the lists. */
export default function AdminAccountsError({ retry }: { error: unknown; retry: () => void }) {
  return <AthleteListError onRetry={retry} />;
}
