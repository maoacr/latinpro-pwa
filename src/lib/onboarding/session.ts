import "server-only";

import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { onboardingTarget, pendingOnboardingPath } from "@/lib/auth/access";
import { type AppRole, LOGIN_PATH, SESSION_EXPIRED_PATH } from "@/lib/auth/roles";
import { IMAGE_LATER_COOKIE } from "@/lib/image-use/later";
import { createClient } from "@/lib/supabase/server";

import { fetchOnboardingState } from "./state";

/**
 * Signed-in, active account on a /bienvenida page (defense in depth after the proxy):
 * redirects away when there is no session, the account is not active, or the user
 * does not belong on `path` (another pending step, or the onboarding is done).
 */
export async function requireOnboardingStep(path: string) {
  // Supabase Auth reads the clock as soon as the client exists: keep it out of every
  // prerender (same as getCurrentAccount).
  await io();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(SESSION_EXPIRED_PATH);

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role, status")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw new Error(`profiles: ${error.code}`);
  if (!profile || profile.status !== "active") redirect(LOGIN_PATH);

  const role: AppRole = profile.role;
  const postponedBy = (await cookies()).get(IMAGE_LATER_COOKIE)?.value;
  const state = await fetchOnboardingState(supabase, user.id, postponedBy);
  const target = onboardingTarget(path, role, pendingOnboardingPath({ role, ...state }));
  if (target !== path) redirect(target);
  return { supabase, userId: user.id, role };
}
