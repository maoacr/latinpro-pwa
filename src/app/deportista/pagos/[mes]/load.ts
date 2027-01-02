import "server-only";

import { notFound } from "next/navigation";

import { periodFromSegment } from "@/lib/payments/athlete";
import { loadAthletePayment, loadPaymentSettings } from "@/lib/payments/athlete-data";
import { athleteData } from "@/lib/plans/session";

export type MonthParams = Promise<{ mes: string }>;

/** The signed-in athlete's payment of the URL month (YYYY-MM), or 404. */
export async function loadMonth(params: MonthParams) {
  const period = periodFromSegment((await params).mes);
  if (!period) notFound();
  const { payment, ...rest } = await athleteData(async (session) => {
    const [payment, settings] = await Promise.all([
      loadAthletePayment(session.supabase, period),
      loadPaymentSettings(session.supabase),
    ]);
    return { ...session, payment, settings };
  });
  if (!payment) notFound();
  return { ...rest, payment, segment: period.slice(0, 7) };
}
