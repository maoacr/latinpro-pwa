import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { type LockoutConfig, lockoutConfig } from "@/lib/auth/lockout-config";
import type { Database } from "@/lib/supabase/database.types";

/*
 * Login lockout values from `public.settings` (S6; ADR-0007, ADR-0036: business values
 * are settings). The lockout_* keys are admin-only (is_public = false), so the login
 * flow reads them with the service-role client. Any missing or invalid key falls back
 * to the `lockout-config` default, and so does a failed query: the lockout is always
 * enforced with some limit.
 */

export type LockoutSettingsClient = SupabaseClient<Database>;

export const LOCKOUT_SETTING_KEYS = [
  "lockout_user_max",
  "lockout_ip_max",
  "lockout_window_minutes",
] as const;

type LockoutSettingKey = (typeof LOCKOUT_SETTING_KEYS)[number];

const FIELD_BY_KEY: Record<LockoutSettingKey, keyof LockoutConfig> = {
  lockout_user_max: "usernameMaxAttempts",
  lockout_ip_max: "ipMaxAttempts",
  lockout_window_minutes: "windowMinutes",
};

function isLockoutKey(key: string): key is LockoutSettingKey {
  return (LOCKOUT_SETTING_KEYS as readonly string[]).includes(key);
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

/** Defaults overridden by every valid lockout_* row (positive integers only). */
export function lockoutConfigFromSettings(
  rows: readonly { key: string; value: unknown }[],
): LockoutConfig {
  const config: LockoutConfig = { ...lockoutConfig };
  for (const { key, value } of rows) {
    if (isLockoutKey(key) && isPositiveInteger(value)) config[FIELD_BY_KEY[key]] = value;
  }
  return config;
}

/** Reads the lockout settings with the service-role client; defaults on any failure. */
export async function loadLockoutConfig(client: LockoutSettingsClient): Promise<LockoutConfig> {
  try {
    const { data, error } = await client
      .from("settings")
      .select("key, value")
      .in("key", LOCKOUT_SETTING_KEYS);
    if (error || !data) {
      console.error(`lockout settings: ${error?.message ?? "no data"}; using defaults`);
      return { ...lockoutConfig };
    }
    return lockoutConfigFromSettings(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`lockout settings: ${message}; using defaults`);
    return { ...lockoutConfig };
  }
}
