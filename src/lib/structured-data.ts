import {
  phoneE164,
  siteDescription,
  siteName,
  siteUrl,
} from "@/lib/site";

/**
 * JSON-LD for the academy (ADR-0029). `sameAs` is omitted on purpose: the
 * @somoslatinpro profile URLs are not confirmed yet.
 */
export function academyJsonLd() {
  const logo = `${siteUrl}/brand/latinpro-logo.webp`;

  return {
    "@context": "https://schema.org",
    "@type": "SportsActivityLocation",
    name: siteName,
    description: siteDescription,
    url: `${siteUrl}/`,
    logo,
    image: logo,
    telephone: phoneE164,
    foundingDate: "2017",
    address: {
      "@type": "PostalAddress",
      addressLocality: "Fusagasugá",
      addressRegion: "Cundinamarca",
      addressCountry: "CO",
    },
  };
}

/** Serializes JSON-LD safely for an inline script tag. */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
