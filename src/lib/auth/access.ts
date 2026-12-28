import { type AppRole, LOGIN_PATH, SESSION_EXPIRED_PATH, areaRoleForPath, homeForRole } from "./roles";

/**
 * Route protection rules (S4), pure so the proxy stays thin:
 *
 * - private route without session          -> /login
 * - private route with an expired session   -> /sesion-expirada
 * - inactive/retired account (or no profile) -> signed out, private routes -> /login
 * - another role's area                     -> the user's own home
 * - /login while signed in                  -> the user's home
 */

export type SessionState =
  | { kind: "none" }
  | { kind: "expired" }
  | { kind: "user"; role: AppRole; active: boolean };

export type AccessDecision =
  | { action: "allow"; signOut?: true }
  | { action: "redirect"; to: string; signOut?: true };

export function resolveAccess({
  pathname,
  session,
}: {
  pathname: string;
  session: SessionState;
}): AccessDecision {
  const area = areaRoleForPath(pathname);

  if (session.kind === "user" && !session.active) {
    return area
      ? { action: "redirect", to: LOGIN_PATH, signOut: true }
      : { action: "allow", signOut: true };
  }

  if (session.kind === "user") {
    if (pathname === LOGIN_PATH) return { action: "redirect", to: homeForRole(session.role) };
    if (area && area !== session.role) {
      return { action: "redirect", to: homeForRole(session.role) };
    }
    return { action: "allow" };
  }

  if (!area) return { action: "allow" };
  return {
    action: "redirect",
    to: session.kind === "expired" ? SESSION_EXPIRED_PATH : LOGIN_PATH,
  };
}
