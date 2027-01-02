import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { AuditLog } from "@/components/admin/settings/audit-log";
import { FilteredListLoading } from "@/components/loading/screens";
import { loadAudit } from "@/lib/audit/data";
import { parseAuditFilters } from "@/lib/audit/filters";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Auditoría",
  robots: { index: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function Audit({ searchParams }: { searchParams: SearchParams }) {
  const filters = parseAuditFilters(await searchParams);
  await io();
  const { entries, hasMore } = await loadAudit(await createClient(), filters, new Date());
  return <AuditLog filters={filters} entries={entries} hasMore={hasMore} />;
}

/** "Admin · movil|tablet|escritorio · auditoria" (ADR-0036, L99): audit_entries() checks the role. */
export default function AuditPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<FilteredListLoading tabs={4} search />}>
      <Audit searchParams={searchParams} />
    </Suspense>
  );
}
