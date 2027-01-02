import "server-only";

import { io } from "next/cache";
import { cache } from "react";

import { createClient } from "@/lib/supabase/server";

import { claimedUser, onceVerified } from "./verified-user";

type Client = Awaited<ReturnType<typeof createClient>>;

async function readProfile(client: Client, userId: string) {
  const { data, error } = await client
    .from("profiles")
    .select("id, role, status, username, first_name, first_surname")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new Error(`profiles: ${error.code}`);
  return data;
}

/**
 * The session of this request, shared by the shell and the page: one client, one check with
 * Supabase Auth (`getUser`) and one read of her own `profiles` row (RLS), however many ask.
 * `cache` only lives while one page renders: another request, or a server action, checks again.
 *
 * `claimed` is who the cookie says she is: enough to start a read with RLS, never to show it.
 * `verified` is null when there is no valid session; its `data`, when she has no profile.
 */
export const openSession = cache(async () => {
  // Supabase Auth reads the clock (token expiry) as soon as the client exists: keep the whole
  // read out of every prerender (build time and runtime prefetch).
  await io();
  const supabase = await createClient();
  const claimed = await claimedUser(supabase);
  const verified = claimed === null ? Promise.resolve(null) : onceVerified(supabase, claimed, readProfile(supabase, claimed));
  // Whoever awaits it gets the error; a page that leaves before must not take the process down.
  verified.catch(() => {});
  return { supabase, claimed, verified };
});
