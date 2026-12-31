import type { Metadata } from "next";
import { Suspense } from "react";

import { OwnUpload } from "@/components/documents/own-documents";

export const metadata: Metadata = {
  title: "Subir documento",
  robots: { index: false },
};

/** "Subir documento" of one requested document (ADR-0033). */
export default function CoachUploadPage({ params }: { params: Promise<{ solicitud: string }> }) {
  return (
    <Suspense fallback={null}>
      <OwnUpload audience="coach" params={params} />
    </Suspense>
  );
}
