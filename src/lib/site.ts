const FALLBACK_SITE_URL = "http://localhost:3000";

/** Public base URL of the site, without trailing slash. */
export const siteUrl = (
  process.env.NEXT_PUBLIC_SITE_URL || FALLBACK_SITE_URL
).replace(/\/+$/, "");

/** Brand name as written in the Claude Design system (ADR-0030). */
export const siteName = "Latin Pro";

export const siteDescription =
  "Academia de gimnasia artística en Fusagasugá, Cundinamarca, desde 2017. Para niñas desde los 5 años: entrenamiento competitivo de niveles 1 a 5 (USAG) y recreativo.";

/** Contact phone in E.164 and as shown on the design. */
export const phoneE164 = "+573232940600";
export const phoneDisplay = "+57 3232940600";

/** WhatsApp contact link (the landing's main call to action). */
export const whatsappUrl = "https://wa.me/573232940600";

/** Social handle on Facebook, Instagram and TikTok. */
export const socialHandle = "@somoslatinpro";

/** Private areas that must never be indexed (ADR-0029). */
export const privatePaths = ["/login", "/admin", "/entrenador", "/deportista", "/sesion-expirada"] as const;
