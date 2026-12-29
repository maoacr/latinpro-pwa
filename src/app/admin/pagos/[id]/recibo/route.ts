import type { NextRequest } from "next/server";
import { z } from "zod";

import { callerIsActiveAdmin } from "@/lib/athletes/create-athlete";
import { loadAdminPayment } from "@/lib/payments/admin-data";
import { receiptUrl } from "@/lib/payments/athlete-data";
import { createClient } from "@/lib/supabase/server";

/*
 * Receipt of one payment for the admin viewer (S4; ADR-0012/0014: private bucket,
 * short-lived signed URLs). Signs when opened and redirects there. Active admin only;
 * 404 otherwise.
 */
export async function GET(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const notFound = () => new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  try {
    const parsed = z.uuid().safeParse((await ctx.params).id);
    if (!parsed.success) return notFound();
    const client = await createClient();
    if (!(await callerIsActiveAdmin(client))) return notFound();
    const payment = await loadAdminPayment(client, parsed.data);
    if (!payment?.receiptPath || payment.receiptDeleted) return notFound();
    const url = await receiptUrl(client, payment.receiptPath);
    if (!url) return notFound();
    return new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "no-store" } });
  } catch (error) {
    console.error(`admin receipt route: ${error instanceof Error ? error.name : "unknown error"}`);
    return notFound();
  }
}
