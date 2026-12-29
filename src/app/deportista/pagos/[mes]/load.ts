import "server-only";

import { notFound } from "next/navigation";

import { periodFromSegment } from "@/lib/payments/athlete";
import { loadAthletePayment, loadPaymentSettings } from "@/lib/payments/athlete-data";
import { athleteSession } from "@/lib/plans/session";

export type MonthParams = Promise<{ mes: string }>;

/** The signed-in athlete's payment of the URL month (YYYY-MM), or 404. */
export async function loadMonth(params: MonthParams) {
  const session = await athleteSession({ redirectAway: true });
  if (!session) notFound();
  const period = periodFromSegment((await params).mes);
  if (!period) notFound();
  const [payment, settings] = await Promise.all([
    loadAthletePayment(session.supabase, period),
    loadPaymentSettings(session.supabase),
  ]);
  if (!payment) notFound();
  return { ...session, payment, settings, segment: period.slice(0, 7) };
}
