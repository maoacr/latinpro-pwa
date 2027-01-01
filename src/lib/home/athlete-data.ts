import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { addDays, bogotaDate } from "@/lib/attendance/dates";
import { loadChecklist } from "@/lib/documents/data";
import { type Progress, progressOf } from "@/lib/documents/document";
import { loadPendingChange } from "@/lib/guardians/data";
import { listAthleteGroups } from "@/lib/groups/groups";
import { loadGroupChanges } from "@/lib/hours/data";
import { type GroupClassChange, comingChanges } from "@/lib/hours/hours";
import { permissionPending } from "@/lib/image-use/answer";
import { loadImageStatus } from "@/lib/image-use/data";
import { type AthletePayment, loadAthletePayments, loadPaymentSettings } from "@/lib/payments/athlete-data";
import type { DueDays } from "@/lib/payments/due-days";
import { bogotaMonth } from "@/lib/payments/month";
import { type PersonalizedClass, academyCancellations, listRange } from "@/lib/personalized/classes";
import { loadPersonalizedClasses, loadPersonalizedSummary } from "@/lib/personalized/data";
import { type MyPlan, loadMyPlan } from "@/lib/plans/data";
import type { Database } from "@/lib/supabase/database.types";
import { scopeLevelLabel } from "@/lib/training/scope";

import { type ClassUsage, type GroupClass, type NextClass, homePayments, nextClass } from "./athlete";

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
  dueDays: DueDays;
  plan: Pick<MyPlan, "current" | "scheduled" | "monthClasses">;
  usage: ClassUsage;
  /** Personalized classes she can book, this month and the next. */
  toBook: number;
  /** What the academy asks of her and is still missing, with the permission of her photos. */
  documents: Progress;
  /** Who has to accept to be her main guardian, when the academy asked for it (L102). */
  nextGuardian: string | null;
  /** Cancelled classes of her groups and their make-ups. */
  changes: GroupClassChange[];
  /** Personalized classes the academy cancelled. */
  cancelled: PersonalizedClass[];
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

const groupClassesSchema = z.array(
  z.object({ groupId: z.string(), date: z.string(), startsAt: z.string(), endsAt: z.string() }),
);

/** Days ahead the next class is looked for: a long closure must not hide it. */
const AHEAD_DAYS = 31;

async function loadGroupClasses(client: Client, today: string): Promise<GroupClass[]> {
  const { data, error } = await client.rpc("my_group_classes", { p_from: today, p_to: addDays(today, AHEAD_DAYS) });
  if (error) throw new Error(`my_group_classes: ${error.code}`);
  return groupClassesSchema.parse(data);
}

export async function loadAthleteHome(client: Client, userId: string, now: Date): Promise<AthleteHomeData> {
  const month = bogotaMonth(now);
  const today = bogotaDate(now);
  const [
    greeting, groups, payments, settings, plan, usage, groupClasses, personalized, summary, changes, documents, image,
    guardianChange,
  ] = await Promise.all([
    loadGreeting(client, userId),
    listAthleteGroups(client, userId),
    loadAthletePayments(client),
    loadPaymentSettings(client),
    loadMyPlan(client, userId, now),
    loadClassUsage(client, month),
    loadGroupClasses(client, today),
    loadPersonalizedClasses(client, { from: today, to: listRange(today).to }),
    loadPersonalizedSummary(client),
    loadGroupChanges(client, today),
    loadChecklist(client, "athlete", userId),
    loadImageStatus(client, userId),
    loadPendingChange(client, userId),
  ]);
  return {
    ...greeting,
    month,
    nextClass: nextClass({ groups, groupClasses, personalized }, now),
    payments: homePayments(payments, month),
    dueDays: settings.dueDays,
    plan,
    usage,
    toBook: summary.bookable,
    nextGuardian: guardianChange && guardianChange.next.name,
    documents: progressOf(documents, permissionPending(image)),
    changes: comingChanges(changes, today),
    cancelled: academyCancellations(personalized, today),
  };
}
