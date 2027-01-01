import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminAccount } from "@/components/admin/admins/admin-account";
import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { loadAccountLock } from "@/lib/auth/account-locks-data";

import { unlockAccountAction } from "../actions";
import { type AdminParams, loadAdmin } from "./load";

export const metadata: Metadata = {
  title: "Cuenta de admin",
  robots: { index: false },
};

async function Account({ params }: { params: AdminParams }) {
  const { admin, supabase } = await loadAdmin(params);
  const lock = admin.active ? await loadAccountLock(supabase, admin.id) : null;
  return <AdminAccount admin={admin} lock={lock} unlockAction={unlockAccountAction.bind(null, admin.id)} />;
}

/** The account of another admin (ADR-0036, L97). */
export default function AdminAccountPage({ params }: { params: AdminParams }) {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <Account params={params} />
    </Suspense>
  );
}
