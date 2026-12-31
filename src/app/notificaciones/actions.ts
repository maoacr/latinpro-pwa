"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { anySession } from "@/lib/auth/role-session";
import { getSenderEnv } from "@/lib/env";
import { deviceSchema, removeDevice, saveDevice } from "@/lib/notices/devices";
import { SENDER_PATH } from "@/lib/notices/paths";
import { siteUrl } from "@/lib/site";
import { createAdminClient } from "@/lib/supabase/admin";

/*
 * Actions of the notices, shared by the three roles (ADR-0039). Each one acts on the signed-in
 * person only. Logs only codes: the address of a device is a secret.
 */

export type NoticeActionResult = { status: "saved" | "error" };

const failed = (action: string, error: unknown): NoticeActionResult => {
  console.error(`${action}: ${error instanceof Error ? error.message : "unknown error"}`);
  return { status: "error" };
};

/**
 * This device takes her notices. It also tells the database where to ask for them to be sent
 * and with which secret, so nobody has to copy either by hand.
 */
export async function saveDeviceAction(values: unknown): Promise<NoticeActionResult> {
  const parsed = deviceSchema.safeParse(values);
  const env = getSenderEnv();
  if (!parsed.success || !env) return { status: "error" };
  try {
    const session = await anySession();
    if (!session) return { status: "error" };
    const admin = createAdminClient();
    await saveDevice(admin, session.userId, parsed.data);
    const { error } = await admin.rpc("connect_notice_sender", {
      p_url: `${siteUrl}${SENDER_PATH}`,
      p_secret: env.CRON_SECRET,
    });
    if (error) throw new Error(`connect_notice_sender: ${error.code}`);
    return { status: "saved" };
  } catch (error) {
    return failed("saveDevice", error);
  }
}

export async function removeDeviceAction(endpoint: unknown): Promise<NoticeActionResult> {
  const parsed = deviceSchema.shape.endpoint.safeParse(endpoint);
  if (!parsed.success) return { status: "error" };
  try {
    const session = await anySession();
    if (!session) return { status: "error" };
    await removeDevice(createAdminClient(), session.userId, parsed.data);
    return { status: "saved" };
  } catch (error) {
    return failed("removeDevice", error);
  }
}

/** Marks some of her notices as read, or all of them with null. */
export async function markNoticesReadAction(ids: unknown): Promise<NoticeActionResult> {
  const parsed = z.array(z.uuid()).min(1).max(100).nullable().safeParse(ids);
  if (!parsed.success) return { status: "error" };
  try {
    const session = await anySession();
    if (!session) return { status: "error" };
    const { error } = await session.supabase.rpc("mark_notices_read", parsed.data ? { p_ids: parsed.data } : {});
    if (error) throw new Error(`mark_notices_read: ${error.code}`);
    // The count of the bell is in the layout.
    revalidatePath("/", "layout");
    return { status: "saved" };
  } catch (error) {
    return failed("markNoticesRead", error);
  }
}
