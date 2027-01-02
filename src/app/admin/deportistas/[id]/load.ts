import "server-only";

import { notFound } from "next/navigation";

import { getAthleteProfile } from "@/lib/athletes/profile";
import { roleData } from "@/lib/auth/role-session";

export type ProfileParams = Promise<{ id: string }>;
export type ProfileSearchParams = Promise<Record<string, string | string[] | undefined>>;

/**
 * Athlete of the profile screens (S8), read with the signed-in admin's client (RLS).
 * Unknown ids (or non-athletes) render the designed 404 (`not-found.tsx`).
 */
export async function loadProfile(params: ProfileParams) {
  const { id } = await params;
  const { profile, supabase } = await roleData("admin", async ({ supabase }) => ({
    supabase,
    profile: await getAthleteProfile(supabase, id),
  }));
  if (!profile) notFound();
  return { profile, supabase };
}

export function firstParam(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}
