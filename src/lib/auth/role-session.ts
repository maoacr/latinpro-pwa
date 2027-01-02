import "server-only";

import { redirect } from "next/navigation";

import type { createClient } from "@/lib/supabase/server";

import { type AppRole, LOGIN_PATH, SESSION_EXPIRED_PATH, homeForRole } from "./roles";
import { openSession } from "./session";

export type RoleSession = { supabase: Awaited<ReturnType<typeof createClient>>; userId: string };

/** Where somebody who is not a signed-in, active account of `role` belongs; null when she is one. */
function wayOut(account: { data: { role: AppRole; status: string } | null } | null, role: AppRole): string | null {
  if (!account) return SESSION_EXPIRED_PATH;
  if (account.data?.status !== "active") return LOGIN_PATH;
  return account.data.role === role ? null : homeForRole(account.data.role);
}

/**
 * Signed-in, active account of `role` for a private page or action (defense in depth
 * after the proxy and the shell): redirects otherwise when `redirectAway`, or returns
 * null.
 */
export async function roleSession(
  role: AppRole,
  { redirectAway }: { redirectAway: boolean },
): Promise<RoleSession | null> {
  const { supabase, verified } = await openSession();
  const account = await verified;
  const out = wayOut(account, role);
  if (out !== null || !account) {
    if (redirectAway && out !== null) redirect(out);
    return null;
  }
  return { supabase, userId: account.userId };
}

/**
 * What a private page of `role` shows, asked for while the session is checked and not after it.
 * The check decides: without a signed-in, active account of `role` it redirects, and what was read
 * is dropped. Meanwhile the database answers her token, with her RLS, and nobody else's.
 */
export async function roleData<Data>(role: AppRole, load: (session: RoleSession) => Promise<Data>): Promise<Data> {
  const { supabase, claimed, verified } = await openSession();
  const data = claimed === null ? null : load({ supabase, userId: claimed });
  data?.catch(() => {});
  const out = wayOut(await verified, role);
  if (out !== null || !data) redirect(out ?? SESSION_EXPIRED_PATH);
  return data;
}

/** Signed-in, active account of any role, for the actions the three roles share. */
export async function anySession() {
  const { supabase, verified } = await openSession();
  const account = await verified;
  if (account?.data?.status !== "active") return null;
  return { supabase, userId: account.userId, role: account.data.role };
}
