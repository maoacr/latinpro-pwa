import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { loadBoard } from "@/lib/attendance/data";
import { bogotaDate } from "@/lib/attendance/dates";
import type { LockedAccounts } from "@/lib/auth/account-lock";
import { loadLockedAccounts } from "@/lib/auth/account-locks-data";
import { loadAdminPayments } from "@/lib/payments/admin-data";
import { loadPaymentSettings } from "@/lib/payments/athlete-data";
import type { Database } from "@/lib/supabase/database.types";

import { type AthleteAlerts, type TodaySummary, todaySummary } from "./admin";

/*
 * Everything the admin's "Inicio" shows, read with the admin's own client (RLS). Overdue
 * payments are counted with the same read as their list, so both always agree. Errors
 * carry only table or function names and codes.
 */

type Client = SupabaseClient<Database>;

export type AdminHomeData = {
  activeAthletes: number;
  toConfirm: number;
  overdue: number;
  today: TodaySummary;
  alerts: AthleteAlerts;
  locked: LockedAccounts;
};

async function countActiveAthletes(client: Client): Promise<number> {
  const { count, error } = await client
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("role", "athlete")
    .eq("status", "active");
  if (error) throw new Error(`profiles: ${error.code}`);
  return count ?? 0;
}

async function countToConfirm(client: Client): Promise<number> {
  const { count, error } = await client
    .from("payments")
    .select("id", { count: "exact", head: true })
    .eq("status", "to_confirm");
  if (error) throw new Error(`payments: ${error.code}`);
  return count ?? 0;
}

async function countOverdue(client: Client, now: Date): Promise<number> {
  const { dueDays } = await loadPaymentSettings(client);
  const rows = await loadAdminPayments(client, { tab: "to_confirm", month: null, overdue: true }, { now, dueDays });
  return rows.length;
}

const athletesSchema = z.array(z.object({ id: z.string(), name: z.string(), isMinor: z.boolean() }));
const alertsSchema = z.object({
  minorMismatch: athletesSchema,
  withoutPlan: athletesSchema,
  withoutTerms: athletesSchema,
});

async function loadAlerts(client: Client): Promise<AthleteAlerts> {
  const { data, error } = await client.rpc("athlete_alerts");
  if (error) throw new Error(`athlete_alerts: ${error.code}`);
  return alertsSchema.parse(data);
}

export async function loadAdminHome(client: Client, now: Date): Promise<AdminHomeData> {
  const today = bogotaDate(now);
  const [activeAthletes, toConfirm, overdue, classes, alerts, locked] = await Promise.all([
    countActiveAthletes(client),
    countToConfirm(client),
    countOverdue(client, now),
    loadBoard(client, { from: today, to: today }),
    loadAlerts(client),
    loadLockedAccounts(client),
  ]);
  return { activeAthletes, toConfirm, overdue, today: todaySummary(classes), alerts, locked };
}
