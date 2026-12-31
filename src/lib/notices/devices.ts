import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { Database } from "@/lib/supabase/database.types";

/*
 * Devices that take notices (ADR-0039): what the browser gives when she turns them on. The
 * address decides where the server will send, so only the push services of the browsers are
 * accepted: it can never be pointed at another machine.
 */

const HOSTS = ["fcm.googleapis.com", "updates.push.services.mozilla.com"];
const HOST_SUFFIXES = [".push.apple.com", ".push.services.mozilla.com", ".notify.windows.com"];

export function isPushEndpoint(value: string): boolean {
  if (!URL.canParse(value)) return false;
  const { protocol, hostname, port, username, password } = new URL(value);
  if (protocol !== "https:" || port !== "" || username !== "" || password !== "") return false;
  return HOSTS.includes(hostname) || HOST_SUFFIXES.some((suffix) => hostname.endsWith(suffix));
}

const base64Url = z.string().regex(/^[A-Za-z0-9_-]+={0,2}$/);

/** `PushSubscription.toJSON()`: a P-256 public key (65 bytes) and a 16-byte secret. */
export const deviceSchema = z.object({
  endpoint: z.string().max(2048).refine(isPushEndpoint),
  keys: z.object({ p256dh: base64Url.min(86).max(90), auth: base64Url.min(21).max(26) }),
});

export type DeviceKeys = z.infer<typeof deviceSchema>;

type AdminClient = SupabaseClient<Database>;

/**
 * Saves this device for her, and takes it from whoever had it before on the same phone.
 * With the service role: nobody reads or writes this table from a browser.
 */
export async function saveDevice(admin: AdminClient, profileId: string, device: DeviceKeys): Promise<void> {
  const { error } = await admin.from("push_subscriptions").upsert(
    {
      profile_id: profileId,
      endpoint: device.endpoint,
      p256dh: device.keys.p256dh,
      auth: device.keys.auth,
      confirmed_at: new Date().toISOString(),
    },
    { onConflict: "endpoint" },
  );
  if (error) throw new Error(`push_subscriptions: ${error.code}`);
}

export async function removeDevice(admin: AdminClient, profileId: string, endpoint: string): Promise<void> {
  const { error } = await admin.from("push_subscriptions").delete().eq("profile_id", profileId).eq("endpoint", endpoint);
  if (error) throw new Error(`push_subscriptions: ${error.code}`);
}
