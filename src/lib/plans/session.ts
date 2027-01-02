import "server-only";

import { type RoleSession, roleData, roleSession } from "@/lib/auth/role-session";

/** Signed-in, active athlete for the athlete's pages and actions. */
export const athleteSession = (options: { redirectAway: boolean }) => roleSession("athlete", options);

/** What a page of the athlete shows, read while her session is checked. */
export const athleteData = <Data>(load: (session: RoleSession) => Promise<Data>) => roleData("athlete", load);
