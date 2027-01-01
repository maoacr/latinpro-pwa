import "server-only";

import { notFound, redirect } from "next/navigation";

import { ACCOUNT_PATH } from "@/lib/accounts/account-paths";
import { getAdmin } from "@/lib/admins/list";
import { roleSession } from "@/lib/auth/role-session";

export type AdminParams = Promise<{ id: string }>;

/**
 * The admin of these screens, always another one: her own account opens "Mi cuenta". An unknown
 * id, or someone who is not an admin, renders the 404.
 */
export async function loadAdmin(params: AdminParams) {
  const session = await roleSession("admin", { redirectAway: true });
  const { id } = await params;
  if (!session) notFound();
  if (id === session.userId) redirect(ACCOUNT_PATH.admin);
  const admin = await getAdmin(session.supabase, id);
  if (!admin) notFound();
  return { admin, supabase: session.supabase };
}
