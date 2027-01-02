import type { Metadata } from "next";
import { Suspense } from "react";

import { LockedAccountList } from "@/components/admin/accounts/locked-accounts";
import { ListLoading } from "@/components/loading/screens";
import { loadLockedAccounts } from "@/lib/auth/account-locks-data";
import { roleData } from "@/lib/auth/role-session";

import { unlockAccountAction } from "../cuentas/actions";

export const metadata: Metadata = {
  title: "Cuentas bloqueadas",
  robots: { index: false },
};

async function Locked() {
  const locked = await roleData("admin", ({ supabase }) => loadLockedAccounts(supabase));
  return <LockedAccountList locked={locked} unlockAction={unlockAccountAction} />;
}

/** "Admin · movil|tablet|escritorio · desbloquear cuenta" (ADR-0036, L97). */
export default function LockedAccountsPage() {
  return (
    <Suspense fallback={<ListLoading />}>
      <Locked />
    </Suspense>
  );
}
