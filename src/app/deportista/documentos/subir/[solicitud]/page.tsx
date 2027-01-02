import type { Metadata } from "next";
import { Suspense } from "react";

import { OwnUpload } from "@/components/documents/own-documents";
import { FormLoading } from "@/components/loading/screens";

export const metadata: Metadata = {
  title: "Subir documento",
  robots: { index: false },
};

/** "Subir documento" of one requested document (ADR-0033). */
export default function AthleteUploadPage({ params }: { params: Promise<{ solicitud: string }> }) {
  return (
    <Suspense fallback={<FormLoading fields={1} />}>
      <OwnUpload audience="athlete" params={params} />
    </Suspense>
  );
}
