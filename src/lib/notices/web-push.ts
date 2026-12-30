import "server-only";

import { WebPushError, sendNotification } from "web-push";

import type { SenderEnv } from "@/lib/env";

import { isPushEndpoint } from "./devices";
import type { Deliver, Delivery } from "./sender";

/* The Web Push protocol (VAPID and encryption), with the web-push library (ADR-0010). */

const TIMEOUT_MS = 8000;

/** The push services want an address of the sender; a bare email is a common way to write it. */
const subjectOf = (value: string) => (value.includes(":") ? value : `mailto:${value}`);

/** 404 and 410: the device is gone. 429 and 5xx: later. The rest will not change by insisting. */
export function deliveryFor(status: number | undefined): Delivery {
  if (status === undefined || status === 429 || status >= 500) return "retry";
  return status === 404 || status === 410 ? "gone" : "failed";
}

export function webPushDeliver(env: SenderEnv): Deliver {
  const vapidDetails = {
    subject: subjectOf(env.VAPID_SUBJECT),
    publicKey: env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
    privateKey: env.VAPID_PRIVATE_KEY,
  };
  return async (device, message, { ttl, urgent }) => {
    if (!isPushEndpoint(device.endpoint)) return "gone";
    try {
      await sendNotification(
        { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
        JSON.stringify(message),
        { vapidDetails, TTL: ttl, urgency: urgent ? "high" : "normal", timeout: TIMEOUT_MS },
      );
      return "sent";
    } catch (error) {
      const status = error instanceof WebPushError ? error.statusCode : undefined;
      const delivery = deliveryFor(status);
      // The address of a device is a secret: only the code goes to the log.
      if (delivery !== "gone") console.error(`web push: ${status ?? "no answer"}`);
      return delivery;
    }
  };
}
