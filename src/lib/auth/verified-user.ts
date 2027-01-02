import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

/*
 * Reads for the signed-in user while Supabase Auth checks her session, instead of after it: one
 * trip to Supabase where there were two (log L106).
 *
 * The check is the same: `getUser` asks Supabase Auth, and nothing read is given before it says who
 * she is. The id in the cookie only says which rows to ask for. The database does not trust it
 * either: it checks the signature of the token by itself, and RLS gives each one her own rows.
 *
 * It does not import `server-only` because the proxy bundle does not support that marker.
 */

type Client = SupabaseClient<Database>;

/** User id written in an access token, not checked yet; null when it is not one. */
export function claimedUserId(accessToken: string | undefined): string | null {
  const payload = accessToken?.split(".")[1];
  if (!payload) return null;
  try {
    const { sub } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { sub?: unknown };
    return typeof sub === "string" && sub !== "" ? sub : null;
  } catch {
    return null;
  }
}

/** Who says to be signed in, from the cookies. It only goes to the network to renew an expired token. */
export async function claimedUser(client: Client): Promise<string | null> {
  const { data } = await client.auth.getSession();
  return claimedUserId(data.session?.access_token);
}

/**
 * `data` once Supabase Auth says that the user is `claimed`; null when there is no valid session.
 * What failed for want of a session is not an error of the read.
 */
export async function onceVerified<Data>(
  client: Client,
  claimed: string,
  data: Promise<Data>,
): Promise<{ userId: string; data: Data } | null> {
  // Without a handler, a read that fails before the check ends would take the process down.
  data.catch(() => {});
  const {
    data: { user },
  } = await client.auth.getUser();
  if (user?.id !== claimed) return null;
  return { userId: user.id, data: await data };
}
