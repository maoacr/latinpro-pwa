import "server-only";

import { io } from "next/cache";
import { cache } from "react";

import { createClient } from "@/lib/supabase/server";

/**
 * Signed-in account for the authenticated layouts (one read per request): Supabase
 * Auth user validated with `getUser`, then her own `profiles` row (RLS). Returns null
 * when there is no valid session or no profile.
 */
export const getCurrentAccount = cache(async () => {
  // Supabase Auth reads the clock (token expiry) as soon as the client exists: keep
  // the whole read out of every prerender (build time and runtime prefetch).
  await io();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from("profiles")
    .select("id, role, status, username, first_name, first_surname")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw new Error(`profiles: ${error.message}`);
  return data;
});
