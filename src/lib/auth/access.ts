import {
  ONBOARDING_DATA_PATH,
  ONBOARDING_GUARDIAN_PATH,
  ONBOARDING_IMAGE_PATH,
  ONBOARDING_NOTICES_PATH,
  ONBOARDING_PLAN_PATH,
  ONBOARDING_TERMS_PATH,
  isOnboardingPath,
} from "@/lib/onboarding/paths";
import type { GuardianChangeState } from "@/lib/onboarding/state";

import { type AppRole, LOGIN_PATH, SESSION_EXPIRED_PATH, areaRoleForPath, homeForRole } from "./roles";

/**
 * Route protection rules (S4, S9), pure so the proxy stays thin:
 *
 * - private route without session          -> /login
 * - private route with an expired session   -> /sesion-expirada
 * - inactive/retired account (or no profile) -> signed out, private routes -> /login
 * - first-login gate (S9, ADR-0021, ADR-0022): without the current consents (every
 *   role) -> /bienvenida/terminos; athlete without an answer about her photos and videos
 *   (ADR-0040) -> /bienvenida/fotos-y-videos; athlete without completed personal data ->
 *   /bienvenida/datos; athlete without a plan (S2, ADR-0013) -> /bienvenida/plan;
 *   /bienvenida once done -> the user's home, but /bienvenida/avisos, which an athlete
 *   may open and leave as she likes (ADR-0039)
 * - another main guardian has to accept (L102) -> /bienvenida/acudiente, before the terms because
 *   accepting there accepts them too. Once left for later it is open to her, and holds nobody
 * - a form sent from a /bienvenida page      -> allowed: its action knows what is done and answers
 *   where she goes on (L101). A redirect here would reach the browser as a failure
 * - another role's area                     -> the user's own home
 * - /login while signed in                  -> the user's home
 *
 * /bienvenida is private (session required) but belongs to no role area.
 */

export type SessionState =
  | { kind: "none" }
  | { kind: "expired" }
  | {
      kind: "user";
      role: AppRole;
      active: boolean;
      /** Another main guardian has to accept; only athletes have one. */
      guardianChange?: GuardianChangeState;
      /** Accepted the latest published terms and data policy. */
      consentsOk: boolean;
      /** Nobody has answered about her photos and videos; only athletes are asked. */
      imagePending: boolean;
      /** personal_data.completed_at is set (only required for athletes). */
      personalDataDone: boolean;
      /**
       * Athlete without any plan selection while active packages of her enrollments
       * exist to choose from (S2); only athletes are asked.
       */
      planPending: boolean;
    };

export type AccessDecision =
  | { action: "allow"; signOut?: true }
  | { action: "redirect"; to: string; signOut?: true };

type OnboardingSession = {
  role: AppRole;
  guardianChange?: GuardianChangeState;
  consentsOk: boolean;
  imagePending?: boolean;
  personalDataDone: boolean;
  planPending?: boolean;
};

/** Pending onboarding route of an active user, or null when the onboarding is done. */
export function pendingOnboardingPath(session: OnboardingSession): string | null {
  if (session.role === "athlete" && session.guardianChange === "ask") return ONBOARDING_GUARDIAN_PATH;
  if (!session.consentsOk) return ONBOARDING_TERMS_PATH;
  if (session.role !== "athlete") return null;
  if (session.imagePending) return ONBOARDING_IMAGE_PATH;
  if (!session.personalDataDone) return ONBOARDING_DATA_PATH;
  if (session.planPending) return ONBOARDING_PLAN_PATH;
  return null;
}

/** Where a user who opens a /bienvenida page belongs. */
export function onboardingTarget(pathname: string, session: OnboardingSession): string {
  const pending = pendingOnboardingPath(session);
  if (pending) return pending;
  const isOpen =
    session.role === "athlete" &&
    (pathname === ONBOARDING_NOTICES_PATH || (pathname === ONBOARDING_GUARDIAN_PATH && Boolean(session.guardianChange)));
  return isOpen ? pathname : homeForRole(session.role);
}

export function resolveAccess({
  pathname,
  session,
  isAction = false,
}: {
  pathname: string;
  session: SessionState;
  /** The request sends a form (server action) and does not open the page. */
  isAction?: boolean;
}): AccessDecision {
  const area = areaRoleForPath(pathname);
  const onboarding = isOnboardingPath(pathname);
  const isPrivate = area !== null || onboarding;

  if (onboarding && isAction) return { action: "allow" };

  if (session.kind === "user" && !session.active) {
    return isPrivate
      ? { action: "redirect", to: LOGIN_PATH, signOut: true }
      : { action: "allow", signOut: true };
  }

  if (session.kind === "user") {
    const home = homeForRole(session.role);
    const pending = pendingOnboardingPath(session);

    if (onboarding) {
      const target = onboardingTarget(pathname, session);
      return pathname === target ? { action: "allow" } : { action: "redirect", to: target };
    }
    if (pending && (area || pathname === LOGIN_PATH)) return { action: "redirect", to: pending };
    if (pathname === LOGIN_PATH) return { action: "redirect", to: home };
    if (area && area !== session.role) return { action: "redirect", to: home };
    return { action: "allow" };
  }

  if (!isPrivate) return { action: "allow" };
  return {
    action: "redirect",
    to: session.kind === "expired" ? SESSION_EXPIRED_PATH : LOGIN_PATH,
  };
}
