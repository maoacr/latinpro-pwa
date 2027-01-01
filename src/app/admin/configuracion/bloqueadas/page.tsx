import type { Metadata } from "next";
import { Suspense } from "react";

import { LockedAccountList } from "@/components/admin/accounts/locked-accounts";
import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { Toaster } from "@/components/ui/sonner";
import { loadLockedAccounts } from "@/lib/auth/account-locks-data";
import { roleSession } from "@/lib/auth/role-session";

import { unlockAccountAction } from "../cuentas/actions";

export const metadata: Metadata = {
  title: "Cuentas bloqueadas",
  robots: { index: false },
};

async function Locked() {
  const session = await roleSession("admin", { redirectAway: true });
  if (!session) return null;
  return <LockedAccountList locked={await loadLockedAccounts(session.supabase)} unlockAction={unlockAccountAction} />;
}

/** "Admin · movil|tablet|escritorio · desbloquear cuenta" (ADR-0036, L97). */
export default function LockedAccountsPage() {
  return (
    <>
      <Suspense fallback={<AthleteListLoading />}>
        <Locked />
      </Suspense>
      <Toaster position="top-center" />
    </>
  );
}
