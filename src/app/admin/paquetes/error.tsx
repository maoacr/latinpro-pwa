"use client";

import { PackageListError } from "@/components/admin/packages/package-list-states";

/** "Admin · … · paquetes error": the catalog could not be read. */
export default function PackagesError({ retry }: { error: unknown; retry: () => void }) {
  return <PackageListError onRetry={retry} />;
}
