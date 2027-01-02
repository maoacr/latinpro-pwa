import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { ReactivateAdminForm } from "@/components/admin/admins/admin-leave-forms";
import { ProfileScreenTitle } from "@/components/admin/athletes/athlete-profile";
import { FormLoading } from "@/components/loading/screens";
import { adminPath } from "@/lib/admins/paths";

import { reactivateAdminAction } from "../../actions";
import { type AdminParams, loadAdmin } from "../load";

export const metadata: Metadata = {
  title: "Reactivar cuenta",
  robots: { index: false },
};

async function ReactivateAdmin({ params }: { params: AdminParams }) {
  const { admin } = await loadAdmin(params);
  if (admin.active) redirect(adminPath(admin.id));
  return (
    <div className="flex flex-col gap-section">
      <ProfileScreenTitle title="Reactivar cuenta" />
      <ReactivateAdminForm
        adminId={admin.id}
        name={admin.name}
        reason={admin.reason}
        action={reactivateAdminAction.bind(null, admin.id)}
      />
    </div>
  );
}

/** Brings an admin back (ADR-0036, L97). */
export default function ReactivateAdminPage({ params }: { params: AdminParams }) {
  return (
    <Suspense fallback={<FormLoading fields={1} />}>
      <ReactivateAdmin params={params} />
    </Suspense>
  );
}
