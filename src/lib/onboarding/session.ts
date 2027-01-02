import "server-only";

import { redirect } from "next/navigation";

import { onboardingTarget } from "@/lib/auth/access";
import { LOGIN_PATH, SESSION_EXPIRED_PATH } from "@/lib/auth/roles";
import { openSession } from "@/lib/auth/session";

import { fetchOnboardingState } from "./state";

/**
 * Signed-in, active account on a /bienvenida page (defense in depth after the proxy):
 * redirects away when there is no session, the account is not active, or the user
 * does not belong on `path` (another pending step, or the onboarding is done).
 */
export async function requireOnboardingStep(path: string) {
  const { supabase, claimed, verified } = await openSession();
  const reading = claimed === null ? null : fetchOnboardingState(supabase, claimed);
  reading?.catch(() => {});
  const account = await verified;
  if (!account || !reading) redirect(SESSION_EXPIRED_PATH);
  if (account.data?.status !== "active") redirect(LOGIN_PATH);

  const { role } = account.data;
  const state = await reading;
  const target = onboardingTarget(path, { role, ...state });
  if (target !== path) redirect(target);
  return { supabase, userId: account.userId, role };
}
