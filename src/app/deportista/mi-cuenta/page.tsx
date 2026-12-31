import type { Metadata } from "next";
import { Suspense } from "react";

import { AthleteAccount } from "@/components/account/athlete-account";
import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";

export const metadata: Metadata = {
  title: "Mi cuenta",
  robots: { index: false },
};

/** "Mi cuenta" of the athlete (ADR-0035): her photo, her data, her documents and the notices of this phone. */
export default function MyAccountPage() {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <AthleteAccount />
    </Suspense>
  );
}
