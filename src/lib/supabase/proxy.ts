import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

import { fetchAccountState } from "@/lib/auth/account";
import { type SessionState, resolveAccess } from "@/lib/auth/access";
import { LOGIN_PATH, isPrivatePath } from "@/lib/auth/roles";
import { claimedUser, onceVerified } from "@/lib/auth/verified-user";
import { getPublicEnv } from "@/lib/env";
import { isOnboardingPath } from "@/lib/onboarding/paths";
import { fetchOnboardingState } from "@/lib/onboarding/state";

import type { Database } from "./database.types";

/** Supabase Auth session cookies: `sb-<ref>-auth-token` (and its `.0`, `.1` chunks). */
function hasAuthCookie(request: NextRequest) {
  return request.cookies
    .getAll()
    .some(({ name }) => name.startsWith("sb-") && name.includes("-auth-token"));
}

/** Redirect that keeps the cookies Supabase refreshed or cleared on `response`. */
function redirectTo(request: NextRequest, response: NextResponse, pathname: string) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";
  const redirect = NextResponse.redirect(url);
  // Where she belongs changes with every step, and the back button would follow a kept redirect.
  redirect.headers.set("Cache-Control", "no-store");
  for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
  return redirect;
}

/**
 * Proxy step (S4, S9) for the private role areas, the first-login onboarding
 * (/bienvenida) and /login: refreshes the Supabase session cookies with @supabase/ssr
 * and applies the route protection and onboarding gate of `resolveAccess`.
 *
 * Without session cookies there is nothing to refresh and no network call: private
 * routes go to /login. With cookies, the user is validated against Supabase Auth
 * (`getUser`) while the role/status are read from `profiles`, with the onboarding state
 * (current consents, completed personal data); a cookie that no longer yields a user
 * means the session expired mid-use.
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;
  let response = NextResponse.next({ request });

  // Public pages (landing, session expired) need no session work.
  if (!isPrivatePath(pathname) && !isOnboardingPath(pathname) && pathname !== LOGIN_PATH) {
    return response;
  }

  let session: SessionState = { kind: "none" };
  let signOut: (() => Promise<unknown>) | null = null;

  if (hasAuthCookie(request)) {
    try {
      const env = getPublicEnv();
      const supabase = createServerClient<Database>(
        env.NEXT_PUBLIC_SUPABASE_URL,
        env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
        {
          cookies: {
            getAll() {
              return request.cookies.getAll();
            },
            setAll(cookiesToSet) {
              for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
              response = NextResponse.next({ request });
              for (const { name, value, options } of cookiesToSet) {
                response.cookies.set(name, value, options);
              }
            },
          },
        },
      );
      signOut = () => supabase.auth.signOut({ scope: "local" });

      const claimed = await claimedUser(supabase);
      const verified =
        claimed === null
          ? null
          : await onceVerified(
              supabase,
              claimed,
              Promise.all([fetchAccountState(supabase, claimed), fetchOnboardingState(supabase, claimed)]),
            );
      if (!verified) {
        session = { kind: "expired" };
      } else {
        const [account, onboarding] = verified.data;
        session = account
          ? {
              kind: "user",
              role: account.role,
              active: account.status === "active",
              ...onboarding,
            }
          : { kind: "user", role: "athlete", active: false, ...onboarding };
      }
    } catch {
      // Missing env or Supabase unreachable: treat the session as expired.
      session = { kind: "expired" };
    }
  }

  const isAction = request.method === "POST" && request.headers.has("next-action");
  const decision = resolveAccess({ pathname, session, isAction });
  if (decision.signOut && signOut) {
    try {
      await signOut();
    } catch {
      // Cookies may already be gone.
    }
  }
  return decision.action === "redirect"
    ? redirectTo(request, response, decision.to)
    : response;
}
