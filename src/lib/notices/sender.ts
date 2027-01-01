import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { bogotaDate } from "@/lib/attendance/dates";
import type { AppRole } from "@/lib/auth/roles";
import type { Database } from "@/lib/supabase/database.types";

import { type NoticeContent, type NoticeKind, parseNotice, pushText } from "./notice";
import { NOTICES_PATH } from "./paths";

/*
 * Sends what is waiting (ADR-0039). The database decides what and to whom, and hands over
 * each notice once (claim_notices); here each one goes to every device of the person and the
 * database gets the outcome back (settle_notices).
 */

/** What a push service answered for one device. */
export type Delivery =
  | "sent"
  /** The device no longer takes notices: uninstalled, or turned off in the phone. */
  | "gone"
  /** Not now: busy, or no answer. */
  | "retry"
  | "failed";

export type Device = { id: string; endpoint: string; p256dh: string; auth: string };

/** What public/sw.js reads. */
export type PushMessage = { id: string; title: string; body: string; url: string };

/** `ttl`: seconds the push service keeps it for a phone that is off. */
export type DeliverOptions = { ttl: number; urgent: boolean };
export type Deliver = (device: Device, message: PushMessage, options: DeliverOptions) => Promise<Delivery>;

type Outcome = "sent" | "no_device" | "failed" | "retry";

const claimSchema = z.array(
  z.object({
    id: z.uuid(),
    kind: z.string(),
    data: z.unknown(),
    role: z.enum(["admin", "coach", "athlete"]),
    devices: z.array(z.object({ id: z.uuid(), endpoint: z.string(), p256dh: z.string(), auth: z.string() })),
  }),
);
type Claimed = z.infer<typeof claimSchema>[number];

const BATCH = 50;
/** Notices sent at the same time. */
const PARALLEL = 10;
/** No new batch after this: the route has 60 seconds, and the next minute goes on. */
const TIME_FOR_BATCHES_MS = 35_000;

const DAY_SECONDS = 24 * 60 * 60;

/** The ones that do not change a class wait for a phone that is saving battery. */
const CAN_WAIT: ReadonlySet<NoticeKind> = new Set([
  "payment_due", "payment_confirmed", "payment_rejected", "receipt_received", "document_requested",
  "plan_price_changed", "main_guardian_requested",
]);

/** A reminder is of no use once the class starts; the others are news for a day. */
function optionsFor(notice: NoticeContent, now: Date): DeliverOptions {
  if (notice.kind === "class_reminder") {
    const starts = new Date(`${notice.data.date}T${notice.data.startsAt}:00-05:00`);
    return { ttl: Math.max(60, Math.floor((starts.getTime() - now.getTime()) / 1000)), urgent: true };
  }
  return { ttl: DAY_SECONDS, urgent: !CAN_WAIT.has(notice.kind) };
}

const messageFor = (id: string, notice: NoticeContent, role: AppRole, now: Date): PushMessage => ({
  id,
  ...pushText(notice, role, bogotaDate(now)),
  url: NOTICES_PATH[role],
});

/** One device that got it is enough: a second try would repeat it there. */
function outcomeOf(deliveries: readonly Delivery[]): Outcome {
  if (deliveries.includes("sent")) return "sent";
  if (deliveries.includes("retry")) return "retry";
  return deliveries.includes("failed") ? "failed" : "no_device";
}

async function sendOne(claimed: Claimed, deliver: Deliver, now: Date): Promise<{ outcome: Outcome; gone: string[] }> {
  const notice = parseNotice(claimed);
  if (!notice) {
    console.error(`notices: unreadable ${claimed.kind}`);
    return { outcome: "failed", gone: [] };
  }
  const message = messageFor(claimed.id, notice, claimed.role, now);
  const options = optionsFor(notice, now);
  const deliveries = await Promise.all(claimed.devices.map((device) => deliver(device, message, options)));
  return {
    outcome: outcomeOf(deliveries),
    gone: claimed.devices.filter((_, index) => deliveries[index] === "gone").map(({ id }) => id),
  };
}

export type SendSummary = Record<Outcome, number>;

export async function sendWaitingNotices(
  admin: SupabaseClient<Database>,
  deliver: Deliver,
  clock: () => Date = () => new Date(),
): Promise<SendSummary> {
  const summary: SendSummary = { sent: 0, no_device: 0, failed: 0, retry: 0 };
  const stopAt = clock().getTime() + TIME_FOR_BATCHES_MS;

  while (clock().getTime() < stopAt) {
    const { data, error } = await admin.rpc("claim_notices", { p_limit: BATCH });
    if (error) throw new Error(`claim_notices: ${error.code}`);
    const claimed = claimSchema.parse(data);

    // Settled every few, so a run that dies repeats as little as possible.
    for (let start = 0; start < claimed.length; start += PARALLEL) {
      const group = claimed.slice(start, start + PARALLEL);
      const results = await Promise.all(group.map((notice) => sendOne(notice, deliver, clock())));
      const { error: settleError } = await admin.rpc("settle_notices", {
        p_results: results.map(({ outcome }, index) => ({ id: group[index].id, outcome })),
        p_gone: results.flatMap(({ gone }) => gone),
      });
      if (settleError) throw new Error(`settle_notices: ${settleError.code}`);
      for (const { outcome } of results) summary[outcome] += 1;
    }
    if (claimed.length < BATCH) break;
  }
  return summary;
}
