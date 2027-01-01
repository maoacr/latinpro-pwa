import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { AdminDocuments } from "@/components/documents/admin-documents";
import { Toaster } from "@/components/ui/sonner";
import { listDocuments, loadDocumentTotals } from "@/lib/documents/data";
import { parseDocumentFilters } from "@/lib/documents/filters";
import { listRequestedDocuments } from "@/lib/documents/requests-store";
import { loadImageProgress } from "@/lib/image-use/data";
import { createClient } from "@/lib/supabase/server";

import { deleteEveryDocumentAction, saveRequestAction, switchRequestAction } from "./actions";

export const metadata: Metadata = {
  title: "Documentos",
  robots: { index: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function Documents({ searchParams }: { searchParams: SearchParams }) {
  // Supabase Auth reads the clock as soon as the client exists: keep it out of every
  // prerender (same as getCurrentAccount).
  await io();
  const filters = parseDocumentFilters(await searchParams);
  const supabase = await createClient();
  const { audience } = filters;
  const [requests, { documents, more }, totals, permission] = await Promise.all([
    listRequestedDocuments(supabase, audience),
    listDocuments(supabase, filters, new Date()),
    loadDocumentTotals(supabase, audience),
    audience === "athlete" ? loadImageProgress(supabase) : null,
  ]);
  return (
    <AdminDocuments
      filters={filters}
      requests={requests}
      permission={permission}
      saveRequest={saveRequestAction.bind(null, audience)}
      switchRequest={switchRequestAction}
      documents={documents}
      more={more}
      totals={totals}
      deleteEvery={deleteEveryDocumentAction.bind(null, audience, totals.documents)}
    />
  );
}

/** "Admin · … · documentos": what the academy requests and what was delivered (brief 6.8, ADR-0033). */
export default function AdminDocumentsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <Suspense fallback={<AthleteListLoading />}>
        <Documents searchParams={searchParams} />
      </Suspense>
      <Toaster position="top-center" />
    </>
  );
}
