import type { Metadata } from "next";
import { Suspense } from "react";

import { StaffAccount } from "@/components/account/staff-account";
import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";

export const metadata: Metadata = {
  title: "Mi cuenta",
  robots: { index: false },
};

/** "Mi cuenta" of the coach (ADR-0035): photo, names, phone and the notices of this device. */
export default function MyAccountPage() {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <StaffAccount role="coach" />
    </Suspense>
  );
}
