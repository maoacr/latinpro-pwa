import type { Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";

/*
 * Phone notices on the LOCAL Supabase stack (ADR-0039). The browser of the tests has no push
 * service: its permission and its device are made here, and nothing is sent to anyone.
 */

export type FakePush = { permission: "default" | "denied"; answer?: "granted" | "denied" };

/** Before the first page: what the browser says and answers. It lasts as long as its storage. */
export async function fakePush(page: Page, { permission, answer = "granted" }: FakePush) {
  await page.addInitScript(
    ([initial, next]) => {
      const PERMISSION = "e2e-permission";
      const DEVICE = "e2e-device";
      const permissionNow = () => localStorage.getItem(PERMISSION) ?? initial;
      Object.defineProperty(Notification, "permission", { configurable: true, get: permissionNow });
      Notification.requestPermission = async () => {
        localStorage.setItem(PERMISSION, next);
        return next as NotificationPermission;
      };
      const device = (endpoint: string) =>
        ({
          endpoint,
          toJSON: () => ({ endpoint, keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } }),
          unsubscribe: async () => {
            localStorage.removeItem(DEVICE);
            return true;
          },
        }) as unknown as PushSubscription;
      PushManager.prototype.getSubscription = async () => {
        const endpoint = localStorage.getItem(DEVICE);
        return endpoint ? device(endpoint) : null;
      };
      PushManager.prototype.subscribe = async () => {
        const endpoint = `https://fcm.googleapis.com/e2e/${crypto.randomUUID()}`;
        localStorage.setItem(DEVICE, endpoint);
        return device(endpoint);
      };
    },
    [permission, answer] as const,
  );
}

/** Devices the database holds for a person. */
export async function devicesOf(client: SupabaseClient, profileId: string): Promise<number> {
  const { count, error } = await client
    .from("push_subscriptions")
    .select("id", { count: "exact", head: true })
    .eq("profile_id", profileId);
  if (error) throw new Error(`push_subscriptions: ${error.message}`);
  return count ?? 0;
}
