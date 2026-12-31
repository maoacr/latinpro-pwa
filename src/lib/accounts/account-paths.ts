import type { AppRole } from "@/lib/auth/roles";

/* Addresses of "Mi cuenta" (ADR-0035), on their own so the shell does not load the rest. */

export const ACCOUNT_PATH: Record<AppRole, string> = {
  athlete: "/deportista/mi-cuenta",
  coach: "/entrenador/mi-cuenta",
  admin: "/admin/mi-cuenta",
};

/** Form of one section of the data of the athlete. */
export const athleteSectionPath = (section: string) => `${ACCOUNT_PATH.athlete}/${section}`;

/** Form of the data of a coach or an admin: it is only one. */
export const staffDataPath = (role: Exclude<AppRole, "athlete">) => `${ACCOUNT_PATH[role]}/datos`;
