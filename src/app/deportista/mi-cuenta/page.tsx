import type { Metadata } from "next";
import { Suspense } from "react";

import { MyAccount } from "@/components/account/my-account";
import { DocumentsLink } from "@/components/account/documents-link";
import { DeviceCard } from "@/components/notices/device-card";
import { Toaster } from "@/components/ui/sonner";
import { loadAthleteAccount } from "@/lib/accounts/my-account";
import { loadChecklist } from "@/lib/documents/data";
import { athleteSession } from "@/lib/plans/session";

import { removeOwnPhotoAction, saveOwnPhotoAction } from "./actions";

export const metadata: Metadata = {
  title: "Mi cuenta",
  robots: { index: false },
};

async function Account() {
  const session = await athleteSession({ redirectAway: true });
  if (!session) return null;
  const [account, items] = await Promise.all([
    loadAthleteAccount(session.supabase, session.userId),
    loadChecklist(session.supabase, "athlete", session.userId),
  ]);
  return (
    <>
      <MyAccount
        account={account}
        savePhotoAction={saveOwnPhotoAction}
        removePhotoAction={removeOwnPhotoAction}
      />
      <DocumentsLink items={items} />
      <DeviceCard role="athlete" userId={session.userId} />
    </>
  );
}

/** "Mi cuenta" of the athlete (ADR-0035): for now, her photo, her documents and the notices of this phone. */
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
