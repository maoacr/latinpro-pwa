import type { Metadata } from "next";
import { Suspense } from "react";

import { StaffData } from "@/components/account/staff-account";
import { FormLoading } from "@/components/loading/screens";

export const metadata: Metadata = {
  title: "Editar mis datos",
  robots: { index: false },
};

/** Names and phone of the coach (ADR-0035). */
export default function MyDataPage() {
  return (
    <Suspense fallback={<FormLoading />}>
      <StaffData role="coach" />
    </Suspense>
  );
}
