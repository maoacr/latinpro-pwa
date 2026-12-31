import type { Metadata } from "next";
import { Suspense } from "react";

import { MyAccount } from "@/components/account/my-account";
import { DeviceCard } from "@/components/notices/device-card";
import { Toaster } from "@/components/ui/sonner";
import { loadAthleteAccount } from "@/lib/accounts/my-account";
import { athleteSession } from "@/lib/plans/session";

import { removeOwnPhotoAction, saveOwnPhotoAction } from "./actions";

export const metadata: Metadata = {
  title: "Mi cuenta",
  robots: { index: false },
};

async function Account() {
  const session = await athleteSession({ redirectAway: true });
  if (!session) return null;
  return (
    <>
      <MyAccount
        account={await loadAthleteAccount(session.supabase, session.userId)}
        savePhotoAction={saveOwnPhotoAction}
        removePhotoAction={removeOwnPhotoAction}
      />
      <DeviceCard role="athlete" userId={session.userId} />
    </>
  );
}

/** "Mi cuenta" of the athlete (ADR-0035): for now, her photo and the notices of this phone. */
export default function MyAccountPage() {
  return (
    <>
      <Suspense fallback={null}>
        <Account />
      </Suspense>
      <Toaster position="top-center" />
    </>
  );
}
