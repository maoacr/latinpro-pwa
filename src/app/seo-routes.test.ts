import { describe, expect, it, vi } from "vitest";

// The page imports the login server action, whose modules are marked server-only.
vi.mock("server-only", () => ({}));

import { metadata as loginMetadata } from "@/app/login/page";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { siteUrl } from "@/lib/site";

describe("SEO metadata routes (ADR-0029), browserless", () => {
  it("robots allows the landing and disallows the private areas", () => {
    const result = robots();
    const rules = Array.isArray(result.rules) ? result.rules[0] : result.rules;

    expect(rules.userAgent).toBe("*");
    expect(rules.allow).toBe("/");
    expect(rules.disallow).toEqual(["/login", "/admin", "/entrenador", "/deportista", "/sesion-expirada"]);
    expect(result.sitemap).toBe(`${siteUrl}/sitemap.xml`);
  });

  it("sitemap lists only the landing page", () => {
    expect(sitemap().map((entry) => entry.url)).toEqual([`${siteUrl}/`]);
  });

  it("login page metadata is noindex", () => {
    expect(loginMetadata.robots).toMatchObject({ index: false });
  });
});
