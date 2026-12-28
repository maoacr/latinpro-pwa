/**
 * Roles and their areas (ADR-0015). Each role has a home route; the private areas
 * are the role prefixes below. Spanish paths match the app language:
 *
 *   admin   -> /admin
 *   coach   -> /entrenador
 *   athlete -> /deportista
 */

export type AppRole = "admin" | "coach" | "athlete";

export const ROLE_HOME = {
  admin: "/admin",
  coach: "/entrenador",
  athlete: "/deportista",
} as const satisfies Record<AppRole, string>;

export const LOGIN_PATH = "/login";

/** Designed "Tu sesión expiró" page (Sistema · expired). */
export const SESSION_EXPIRED_PATH = "/sesion-expirada";

export function homeForRole(role: AppRole): string {
  return ROLE_HOME[role];
}

/** Role that owns the area of a path, or null for public paths. */
export function areaRoleForPath(pathname: string): AppRole | null {
  for (const role of Object.keys(ROLE_HOME) as AppRole[]) {
    const home = ROLE_HOME[role];
    if (pathname === home || pathname.startsWith(`${home}/`)) return role;
  }
  return null;
}

export function isPrivatePath(pathname: string): boolean {
  return areaRoleForPath(pathname) !== null;
}
