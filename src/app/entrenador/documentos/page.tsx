import type { Metadata } from "next";
import { Suspense } from "react";

import { OwnDocuments } from "@/components/documents/own-documents";
import { DocumentsLoading } from "@/components/loading/screens";

export const metadata: Metadata = {
  title: "Mis documentos",
  robots: { index: false },
};

/** What the academy asks of the coach, pending or delivered (ADR-0033). It reuses the screen of the athlete. */
export default function CoachDocumentsPage() {
  return (
    <Suspense fallback={<DocumentsLoading />}>
      <OwnDocuments audience="coach" />
    </Suspense>
  );
}
