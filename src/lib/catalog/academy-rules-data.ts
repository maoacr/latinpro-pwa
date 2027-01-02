import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { loadCoachDays } from "@/lib/attendance/data";
import { loadDueDays } from "@/lib/payments/due-days-data";
import { loadMaxPerHour, loadNoticeHours } from "@/lib/personalized/data";
import type { Database } from "@/lib/supabase/database.types";

import { type AcademySettings, type RulesChange, dueDayRule } from "./academy-rules";

/** The rules as the rest of the app reads them, and their only write. */

type Client = SupabaseClient<Database>;

/** As public.submit_payment_receipt when the setting is missing. */
const RETENTION_MONTHS = 12;

async function loadRetentionMonths(client: Client): Promise<number> {
  const { data, error } = await client
    .from("settings")
    .select("value")
    .eq("key", "receipt_retention_months")
    .maybeSingle();
  if (error) throw new Error(`settings: ${error.code}`);
  const months = Number(data?.value);
  return Number.isInteger(months) && months > 0 ? months : RETENTION_MONTHS;
}

export async function loadAcademySettings(client: Client, now: Date): Promise<AcademySettings> {
  const [dueDays, coachDays, noticeHours, maxPerHour, retentionMonths] = await Promise.all([
    loadDueDays(client),
    loadCoachDays(client),
    loadNoticeHours(client),
    loadMaxPerHour(client),
    loadRetentionMonths(client),
  ]);
  const { dueDay, change } = dueDayRule(dueDays, now);
  return { rules: { dueDay, coachDays, noticeHours, maxPerHour, retentionMonths }, dueDayChange: change };
}

export type SaveRulesStatus = "saved" | "month_changed" | "forbidden" | "error";

/** All or nothing. `fromMonth`: the month the admin read next to the day to pay. */
export async function saveAcademyRules(client: Client, change: RulesChange, fromMonth: string): Promise<SaveRulesStatus> {
  const { data, error } = await client.rpc("save_academy_rules", {
    p_due_day: change.dueDay,
    p_due_from: change.dueDay === undefined ? undefined : fromMonth,
    p_coach_days: change.coachDays,
    p_notice_hours: change.noticeHours,
    p_retention_months: change.retentionMonths,
    p_max_per_hour: change.maxPerHour,
  });
  if (error) {
    console.error(`save_academy_rules: ${error.code}`);
    return error.code === "42501" ? "forbidden" : "error";
  }
  return data === "month_changed" ? "month_changed" : "saved";
}
