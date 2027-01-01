import type { NextRequest } from "next/server";

import { anySession } from "@/lib/auth/role-session";
import { imageRecordPdf } from "@/lib/image-use/record-data";

/*
 * The record of a signed permission of photos and videos, as a PDF (ADR-0040). The database says
 * who may read it: herself or an admin. For anybody else it does not exist.
 */
export async function GET(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const notFound = () => new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  try {
    const { id } = await ctx.params;
    if (!/^[1-9]\d{0,14}$/.test(id)) return notFound();
    const session = await anySession();
    const pdf = session && (await imageRecordPdf(session.supabase, Number(id)));
    if (!pdf) return notFound();
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'inline; filename="constancia-fotos-y-videos.pdf"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error(`image record route: ${error instanceof Error ? error.message : "unknown error"}`);
    return notFound();
  }
}
