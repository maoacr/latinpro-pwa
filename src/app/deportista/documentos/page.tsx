import type { Metadata } from "next";
import { Suspense } from "react";

import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { OwnDocuments } from "@/components/documents/own-documents";

export const metadata: Metadata = {
  title: "Mis documentos",
  robots: { index: false },
};

/** "Deportista · … · documentos": what the academy asks of her, pending or delivered (ADR-0033). */
export default function AthleteDocumentsPage() {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <OwnDocuments audience="athlete" />
    </Suspense>
  );
}
