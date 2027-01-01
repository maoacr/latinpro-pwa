import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminList } from "@/components/admin/admins/admin-list";
import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { listAdmins } from "@/lib/admins/list";
import { roleSession } from "@/lib/auth/role-session";

export const metadata: Metadata = {
  title: "Cuentas de admin",
  robots: { index: false },
};

async function Admins() {
  const session = await roleSession("admin", { redirectAway: true });
  if (!session) return null;
  return <AdminList admins={await listAdmins(session.supabase)} ownId={session.userId} />;
}

/** "Admin · movil|tablet|escritorio · cuentas admin" (ADR-0036, L97). */
export default function AdminAccountsPage() {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <Admins />
    </Suspense>
  );
}
