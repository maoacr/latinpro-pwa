import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { listAthleteGroups } from "@/lib/groups/groups";
import { type AthletePayment, loadAthletePayments, loadPaymentSettings } from "@/lib/payments/athlete-data";
import { bogotaMonth } from "@/lib/payments/month";
import { type MyPlan, loadMyPlan } from "@/lib/plans/data";
import type { Database } from "@/lib/supabase/database.types";
import { scopeLevelLabel } from "@/lib/training/scope";

import { type ClassUsage, type NextClass, homePayments, nextClass } from "./athlete";

/*
 * Everything the athlete's "Inicio" shows, read with her own client (RLS: only her rows).
 * Errors carry only table or function names and codes.
 */

type Client = SupabaseClient<Database>;

export type AthleteHomeData = {
  firstName: string;
  /** "Gimnasia artística · Nivel 2" or "Porras", one per enrollment. */
  training: string[];
  /** This month, YYYY-MM-01. */
  month: string;
  nextClass: NextClass | null;
  payments: AthletePayment[];
  dueEndDay: number;
  plan: Pick<MyPlan, "current" | "scheduled" | "monthClasses">;
  usage: ClassUsage;
};

async function loadGreeting(client: Client, userId: string): Promise<Pick<AthleteHomeData, "firstName" | "training">> {
  const { data, error } = await client
    .from("profiles")
    .select("first_name, enrollments(modality, level, disciplines(name, has_levels))")
    .eq("id", userId)
    .single();
  if (error) throw new Error(`profiles: ${error.code}`);
  return {
    firstName: data.first_name,
    training: data.enrollments.map(({ modality, level, disciplines }) =>
      [disciplines.name, scopeLevelLabel({ modality, level, hasLevels: disciplines.has_levels })].filter(Boolean).join(" · "),
    ),
  };
}

const usageSchema = z.object({
  paidClasses: z.number().nullable(),
  takenClasses: z.number(),
  missedClasses: z.number(),
});

/** Classes she pays in the month, how many she came to and how many she missed; `month`: any day of it. */
export async function loadClassUsage(client: Client, month: string): Promise<ClassUsage> {
  const { data, error } = await client.rpc("my_class_usage", { p_month: month });
  if (error) throw new Error(`my_class_usage: ${error.code}`);
  return usageSchema.parse(data);
}

export async function loadAthleteHome(client: Client, userId: string, now: Date): Promise<AthleteHomeData> {
  const month = bogotaMonth(now);
  const [greeting, groups, payments, settings, plan, usage] = await Promise.all([
    loadGreeting(client, userId),
    listAthleteGroups(client, userId),
    loadAthletePayments(client),
    loadPaymentSettings(client),
    loadMyPlan(client, userId, now),
    loadClassUsage(client, month),
  ]);
  return {
    ...greeting,
    month,
    nextClass: nextClass(groups, now),
    payments: homePayments(payments, month),
    dueEndDay: settings.dueEndDay,
    plan,
    usage,
  };
}
