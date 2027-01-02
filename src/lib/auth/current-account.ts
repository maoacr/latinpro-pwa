import "server-only";

import { openSession } from "./session";

/**
 * Signed-in account for the authenticated layouts: her own `profiles` row, once Supabase Auth has
 * validated the session. Null when there is no valid session or no profile.
 */
export async function getCurrentAccount() {
  const { verified } = await openSession();
  return (await verified)?.data ?? null;
}
