import { ADMIN_ATTENDANCE_PATH, COACH_ATTENDANCE_PATH } from "@/lib/attendance/classes";
import { type AppRole, LOGIN_PATH, ROLE_HOME, areaRoleForPath } from "@/lib/auth/roles";

/*
 * Pages that open without signal (ADR-0027). public/sw.js has the same paths: it cannot import
 * them, and its test compares both.
 */

/** "Sin conexión" of each role: what this device keeps to read. */
export const OFFLINE_PATH = {
  admin: `${ROLE_HOME.admin}/sin-conexion`,
  coach: `${ROLE_HOME.coach}/sin-conexion`,
  athlete: `${ROLE_HOME.athlete}/sin-conexion`,
} as const satisfies Record<AppRole, string>;

/** The one without data of anybody. */
export const NO_SIGNAL_PATH = "/sin-conexion";

/** Everything a role keeps. */
export const KEPT_PATHS: Record<AppRole, readonly string[]> = {
  admin: [OFFLINE_PATH.admin, ADMIN_ATTENDANCE_PATH],
  coach: [OFFLINE_PATH.coach, COACH_ATTENDANCE_PATH],
  athlete: [OFFLINE_PATH.athlete],
};

/** The screen she wanted when there was no signal. */
const WANTED_PARAM = "de";

const OFFLINE_PATHS = new Set<string>([NO_SIGNAL_PATH, ...Object.values(OFFLINE_PATH)]);

/** True on the pages that only open without signal. */
export const isOfflinePath = (pathname: string) => OFFLINE_PATHS.has(pathname);

/**
 * The address to go to when the signal comes back: the one she wanted, when it is a screen of
 * this app that can be opened by address, or `home`.
 */
export function wantedAddress(search: string, home: string): string {
  const wanted = new URLSearchParams(search).get(WANTED_PARAM);
  // "//other.site" and "/\other.site" are addresses of another site.
  if (!wanted || !/^\/(?![/\\])/.test(wanted)) return home;
  const url = new URL(wanted, "https://app.invalid");
  const isOurs = url.origin === "https://app.invalid" && (areaRoleForPath(url.pathname) !== null || url.pathname === LOGIN_PATH);
  return isOurs && !isOfflinePath(url.pathname) ? url.pathname + url.search : home;
}
