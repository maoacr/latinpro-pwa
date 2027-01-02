import type { Metadata } from "next";
import { Suspense } from "react";

import { OwnDocuments } from "@/components/documents/own-documents";
import { DocumentsLoading } from "@/components/loading/screens";

export const metadata: Metadata = {
  title: "Mis documentos",
  robots: { index: false },
};

/** "Deportista · … · documentos": what the academy asks of her, pending or delivered (ADR-0033). */
export default function AthleteDocumentsPage() {
  return (
    <Suspense fallback={<DocumentsLoading />}>
      <OwnDocuments audience="athlete" />
    </Suspense>
  );
}
