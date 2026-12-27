import { describe, expect, it } from "vitest";

import { academyJsonLd } from "@/lib/structured-data";
import { siteUrl } from "@/lib/site";

describe("academyJsonLd (ADR-0029)", () => {
  it("describes the academy as a SportsActivityLocation in Fusagasugá", () => {
    expect(academyJsonLd()).toEqual({
      "@context": "https://schema.org",
      "@type": "SportsActivityLocation",
      name: "Latin Pro",
      description: expect.any(String),
      url: `${siteUrl}/`,
      logo: `${siteUrl}/brand/latinpro-logo.webp`,
      image: `${siteUrl}/brand/latinpro-logo.webp`,
      telephone: "+573232940600",
      foundingDate: "2017",
      address: {
        "@type": "PostalAddress",
        addressLocality: "Fusagasugá",
        addressRegion: "Cundinamarca",
        addressCountry: "CO",
      },
    });
  });

  it("omits sameAs because the social profile URLs are not confirmed", () => {
    expect(academyJsonLd()).not.toHaveProperty("sameAs");
  });
});
