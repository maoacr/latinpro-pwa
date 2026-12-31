import type { Metadata } from "next";
import { Suspense } from "react";

import { AthleteSection } from "@/components/account/athlete-account";

export const metadata: Metadata = {
  title: "Editar mis datos",
  robots: { index: false },
};

/** One section of the data of the athlete (ADR-0022, ADR-0035). */
export default function AccountSectionPage({ params }: { params: Promise<{ seccion: string }> }) {
  return (
    <Suspense fallback={null}>
      <AthleteSection params={params} />
    </Suspense>
  );
}
