import type { Metadata } from "next";

import { AdminForm } from "@/components/admin/admins/admin-form";

import { createAdminAction } from "../actions";

export const metadata: Metadata = {
  title: "Nueva cuenta de admin",
  robots: { index: false },
};

/** "Admin · … · cuenta admin alta" and, after saving, the credentials card. */
export default function NewAdminPage() {
  return <AdminForm action={createAdminAction} />;
}
