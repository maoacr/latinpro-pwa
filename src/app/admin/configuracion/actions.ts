"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { callerIsActiveAdmin } from "@/lib/athletes/create-athlete";
import { SETTINGS_PATH, type BrebKeyErrors, type BrebKeyFormValues, parseBrebKeyForm } from "@/lib/catalog/breb-keys";
import { type RulesChange, monthSchema, rulesChangeSchema } from "@/lib/catalog/academy-rules";
import { type SaveRulesStatus, saveAcademyRules } from "@/lib/catalog/academy-rules-data";
import { type ReminderSettings, reminderSettingsSchema, saveReminderSettings } from "@/lib/notices/settings";
import { createClient } from "@/lib/supabase/server";

/*
 * Settings › rules, reminders and Bre-B keys actions (ADR-0036, ADR-0039; P4c / S4; ADR-0034 L42, L60, L61). The caller must be an
 * active admin (checked here and by the breb_keys RLS policies); the trigger
 * breb_keys_keep_one_active refuses removing the last active key (P0001). Changes are
 * audited by the breb_keys audit trigger. Logs only codes.
 */

export type SaveBrebKeyResult =
  | { status: "saved" }
  | { status: "invalid"; errors: BrebKeyErrors }
  | { status: "duplicate" | "missing" | "forbidden" | "error" };

export type DeleteBrebKeysResult = { status: "saved" | "last_key" | "forbidden" | "error" };

async function adminClient() {
  const client = await createClient();
  return (await callerIsActiveAdmin(client)) ? client : null;
}

export type SaveRulesResult = { status: SaveRulesStatus };

/** Saves only the rules in `change`; `fromMonth` is when the admin read that a new day to pay starts. */
export async function saveAcademyRulesAction(change: RulesChange, fromMonth: string): Promise<SaveRulesResult> {
  const parsed = rulesChangeSchema.safeParse(change);
  if (!parsed.success || !monthSchema.safeParse(fromMonth).success) return { status: "error" };
  try {
    const client = await adminClient();
    if (!client) return { status: "forbidden" };
    const status = await saveAcademyRules(client, parsed.data, fromMonth);
    if (status === "saved" || status === "month_changed") revalidatePath(SETTINGS_PATH);
    return { status };
  } catch (error) {
    console.error(`saveAcademyRules: ${error instanceof Error ? error.name : "unknown error"}`);
    return { status: "error" };
  }
}

export type SaveRemindersResult = { status: "saved" | "forbidden" | "error" };

export async function saveRemindersAction(values: ReminderSettings): Promise<SaveRemindersResult> {
  const parsed = reminderSettingsSchema.safeParse(values);
  if (!parsed.success) return { status: "error" };
  try {
    const client = await adminClient();
    if (!client) return { status: "forbidden" };
    await saveReminderSettings(client, parsed.data);
    revalidatePath(SETTINGS_PATH);
    return { status: "saved" };
  } catch (error) {
    console.error(`saveReminders: ${error instanceof Error ? error.message : "unknown error"}`);
    return { status: "error" };
  }
}

export async function saveBrebKeyAction(id: string | null, values: BrebKeyFormValues): Promise<SaveBrebKeyResult> {
  const parsed = parseBrebKeyForm(values ?? {});
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors };
  if (id !== null && !z.uuid().safeParse(id).success) return { status: "error" };
  try {
    const client = await adminClient();
    if (!client) return { status: "forbidden" };
    const row = { label: parsed.value.label, key: parsed.value.key, account_holder: parsed.value.accountHolder };
    const { data, error } = id
      ? await client.from("breb_keys").update(row).eq("id", id).select("id")
      : await client.from("breb_keys").insert(row).select("id");
    if (error) {
      console.error(`saveBrebKey: ${error.code}`);
      if (error.code === "23505") return { status: "duplicate" };
      if (error.code === "42501") return { status: "forbidden" };
      return { status: "error" };
    }
    // An edit of a key deleted meanwhile matches no row: nothing was stored.
    if (!data?.length) return { status: "missing" };
    revalidatePath(SETTINGS_PATH);
    return { status: "saved" };
  } catch (error) {
    console.error(`saveBrebKey: ${error instanceof Error ? error.name : "unknown error"}`);
    return { status: "error" };
  }
}

export async function deleteBrebKeysAction(ids: string[]): Promise<DeleteBrebKeysResult> {
  const parsed = z.array(z.uuid()).min(1).max(50).safeParse(ids);
  if (!parsed.success) return { status: "error" };
  try {
    const client = await adminClient();
    if (!client) return { status: "forbidden" };
    // One statement: removing every active key fails as a whole (trigger, P0001).
    const { error } = await client.from("breb_keys").delete().in("id", parsed.data);
    if (error) {
      console.error(`deleteBrebKeys: ${error.code}`);
      if (error.code === "P0001") return { status: "last_key" };
      if (error.code === "42501") return { status: "forbidden" };
      return { status: "error" };
    }
    revalidatePath(SETTINGS_PATH);
    return { status: "saved" };
  } catch (error) {
    console.error(`deleteBrebKeys: ${error instanceof Error ? error.name : "unknown error"}`);
    return { status: "error" };
  }
}
