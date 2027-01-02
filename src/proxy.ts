import type { NextRequest } from "next/server";

import { updateSession } from "@/lib/supabase/proxy";

/**
 * Next.js 16 Proxy (formerly Middleware): refreshes the Supabase session and
 * protects the private role areas (S4). See `src/lib/supabase/proxy.ts`.
 */
export async function proxy(request: NextRequest) {
  return updateSession(request);
}

/*
 * Every page except Next.js internals and static files, but for what a link of a private area asks
 * for ahead of a tap (log L106). Next answers that with a piece of the page written when the app is
 * built: the skeleton, the same for everybody and with no data. Checking the session for it cost
 * eight requests to Supabase for each link on the screen. The tap itself is always checked.
 *
 * It is left out only when the three headers come together, which is what makes Next answer with
 * that piece and nothing else: one of them alone could open a page without the check.
 */
export const config = {
  matcher: [
    "/((?!(?:admin|entrenador|deportista)(?:/|$)|_next/static|_next/image|favicon.ico|brand/|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml|webmanifest)$).*)",
    {
      source: "/(admin|entrenador|deportista)/:path*",
      missing: [{ type: "header", key: "next-router-segment-prefetch" }],
    },
    {
      source: "/(admin|entrenador|deportista)/:path*",
      missing: [{ type: "header", key: "next-router-prefetch", value: "1" }],
    },
    {
      source: "/(admin|entrenador|deportista)/:path*",
      missing: [{ type: "header", key: "rsc", value: "1" }],
    },
  ],
};
