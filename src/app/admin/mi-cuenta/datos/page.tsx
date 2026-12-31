import type { Metadata } from "next";
import { Suspense } from "react";

import { StaffData } from "@/components/account/staff-account";

export const metadata: Metadata = {
  title: "Editar mis datos",
  robots: { index: false },
};

/** Names and phone of the admin (ADR-0035). */
export default function MyDataPage() {
  return (
    <Suspense fallback={null}>
      <StaffData role="admin" />
    </Suspense>
  );
}
