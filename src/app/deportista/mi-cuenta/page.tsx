import type { Metadata } from "next";
import { Suspense } from "react";

import { AthleteAccount } from "@/components/account/athlete-account";
import { ProfileLoading } from "@/components/loading/screens";

export const metadata: Metadata = {
  title: "Mi cuenta",
  robots: { index: false },
};

/** "Mi cuenta" of the athlete (ADR-0035): her photo, her data, her documents and the notices of this phone. */
export default function MyAccountPage() {
  return (
    <Suspense fallback={<ProfileLoading tabs={0} />}>
      <AthleteAccount />
    </Suspense>
  );
}
