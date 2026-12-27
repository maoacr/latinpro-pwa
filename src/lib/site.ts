const FALLBACK_SITE_URL = "http://localhost:3000";

/** Public base URL of the site, without trailing slash. */
export const siteUrl = (
  process.env.NEXT_PUBLIC_SITE_URL || FALLBACK_SITE_URL
).replace(/\/+$/, "");

export const siteName = "LatinPro";

/** Private areas that must never be indexed (ADR-0029). */
export const privatePaths = ["/login", "/app", "/admin"] as const;
