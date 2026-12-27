"use server";

import {
  loginInputSchema,
  type LoginResult,
} from "@/components/auth/login-schema";

/**
 * Login server action (S10). Placeholder: it validates the input shape and
 * reports the service as unavailable. Authentication (Supabase Auth with the
 * username mapping and per-username lockout, ADR-0007, ADR-0015) is wired in a
 * later task. Credentials are never logged.
 */
export async function login(input: unknown): Promise<LoginResult> {
  const parsed = loginInputSchema.safeParse(input);
  if (!parsed.success) return { status: "invalid" };

  // Auth wired in a later task (ADR-0015).
  return { status: "unavailable" };
}
