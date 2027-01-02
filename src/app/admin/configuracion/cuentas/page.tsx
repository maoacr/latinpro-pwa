import type { Metadata } from "next";
import { Suspense } from "react";

import { AdminList } from "@/components/admin/admins/admin-list";
import { ListLoading } from "@/components/loading/screens";
import { listAdmins } from "@/lib/admins/list";
import { roleData } from "@/lib/auth/role-session";

export const metadata: Metadata = {
  title: "Cuentas de admin",
  robots: { index: false },
};

async function Admins() {
  return roleData("admin", async ({ supabase, userId }) => (
    <AdminList admins={await listAdmins(supabase)} ownId={userId} />
  ));
}

/** "Admin · movil|tablet|escritorio · cuentas admin" (ADR-0036, L97). */
export default function AdminAccountsPage() {
  return (
    <Suspense fallback={<ListLoading />}>
      <Admins />
    </Suspense>
  );
}
