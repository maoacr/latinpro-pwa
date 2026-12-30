import "server-only";

import { io } from "next/cache";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

import { type AppRole, LOGIN_PATH, SESSION_EXPIRED_PATH, homeForRole } from "./roles";

/**
 * Signed-in, active account of `role` for a private page or action (defense in depth
 * after the proxy and the shell): redirects otherwise when `redirectAway`, or returns
 * null.
 */
export async function roleSession(role: AppRole, { redirectAway }: { redirectAway: boolean }) {
  // Supabase Auth reads the clock as soon as the client exists: keep it out of every
  // prerender (same as getCurrentAccount).
  await io();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    if (redirectAway) redirect(SESSION_EXPIRED_PATH);
    return null;
  }
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role, status")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw new Error(`profiles: ${error.code}`);
  if (!profile || profile.status !== "active") {
    if (redirectAway) redirect(LOGIN_PATH);
    return null;
  }
  if (profile.role !== role) {
    if (redirectAway) redirect(homeForRole(profile.role));
    return null;
  }
  return { supabase, userId: user.id };
}

/** Signed-in, active account of any role, for the actions the three roles share. */
export async function anySession() {
  await io();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role, status")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw new Error(`profiles: ${error.code}`);
  if (profile?.status !== "active") return null;
  return { supabase, userId: user.id, role: profile.role };
}
