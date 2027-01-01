import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { RetireAdminForm } from "@/components/admin/admins/admin-leave-forms";
import { AthleteListLoading } from "@/components/admin/athletes/athlete-list-states";
import { ProfileScreenTitle } from "@/components/admin/athletes/athlete-profile";
import { adminPath } from "@/lib/admins/paths";

import { retireAdminAction } from "../../actions";
import { type AdminParams, loadAdmin } from "../load";

export const metadata: Metadata = {
  title: "Dar de baja",
  robots: { index: false },
};

async function RetireAdmin({ params }: { params: AdminParams }) {
  const { admin } = await loadAdmin(params);
  if (!admin.active) redirect(adminPath(admin.id));
  return (
    <div className="flex flex-col gap-6">
      <ProfileScreenTitle title="Dar de baja" />
      <RetireAdminForm adminId={admin.id} name={admin.name} action={retireAdminAction.bind(null, admin.id)} />
    </div>
  );
}

/** "Admin · … · cuenta admin baja" (ADR-0036, L97). */
export default function RetireAdminPage({ params }: { params: AdminParams }) {
  return (
    <Suspense fallback={<AthleteListLoading />}>
      <RetireAdmin params={params} />
    </Suspense>
  );
}
