import "server-only";

import { roleSession } from "@/lib/auth/role-session";

/** Signed-in, active athlete for the athlete's pages and actions. */
export const athleteSession = (options: { redirectAway: boolean }) => roleSession("athlete", options);
