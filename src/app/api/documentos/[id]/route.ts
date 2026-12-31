import type { NextRequest } from "next/server";

import { UUID } from "@/lib/athletes/schema";
import { anySession } from "@/lib/auth/role-session";
import { documentUrl } from "@/lib/documents/data";

/*
 * Opens one document (ADR-0014): signs a link of a minute when it is asked for and redirects
 * there. The database says who may read it: herself, the coach of her group of today or an
 * admin (ADR-0036). For anybody else it does not exist.
 */
export async function GET(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const notFound = () => new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  try {
    const { id } = await ctx.params;
    if (!UUID.test(id)) return notFound();
    const session = await anySession();
    const url = session && (await documentUrl(session.supabase, id));
    if (!url) return notFound();
    return new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "no-store" } });
  } catch (error) {
    console.error(`document route: ${error instanceof Error ? error.message : "unknown error"}`);
    return notFound();
  }
}
