import type { NextRequest } from "next/server";

import { periodFromSegment } from "@/lib/payments/athlete";
import { loadAthletePayment, receiptUrl } from "@/lib/payments/athlete-data";
import { athleteSession } from "@/lib/plans/session";

/*
 * Her receipt of a month (S3; ADR-0014): signs a short-lived URL when she opens it and
 * redirects there, so a link rendered minutes earlier never points to an expired token.
 * Only the signed-in, active athlete's own payment; 404 otherwise.
 */
export async function GET(_request: NextRequest, ctx: { params: Promise<{ mes: string }> }) {
  const notFound = () => new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  try {
    const session = await athleteSession({ redirectAway: false });
    const period = periodFromSegment((await ctx.params).mes);
    if (!session || !period) return notFound();
    const payment = await loadAthletePayment(session.supabase, period);
    if (!payment?.receiptPath || payment.receiptDeleted) return notFound();
    const url = await receiptUrl(session.supabase, payment.receiptPath);
    if (!url) return notFound();
    return new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "no-store" } });
  } catch (error) {
    console.error(`receipt route: ${error instanceof Error ? error.message : "unknown error"}`);
    return notFound();
  }
}
