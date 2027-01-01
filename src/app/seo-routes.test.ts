import { existsSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

// The page imports the login server action, whose modules are marked server-only.
vi.mock("server-only", () => ({}));

import { metadata as loginMetadata } from "@/app/login/page";
import manifest from "@/app/manifest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { siteUrl } from "@/lib/site";

describe("SEO metadata routes (ADR-0029), browserless", () => {
  it("robots allows the landing and disallows the private areas", () => {
    const result = robots();
    const rules = Array.isArray(result.rules) ? result.rules[0] : result.rules;

    expect(rules.userAgent).toBe("*");
    expect(rules.allow).toBe("/");
    expect(rules.disallow).toEqual(["/login", "/admin", "/entrenador", "/deportista", "/sesion-expirada", "/sin-conexion"]);
    expect(result.sitemap).toBe(`${siteUrl}/sitemap.xml`);
  });

  it("sitemap lists only the landing page", () => {
    expect(sitemap().map((entry) => entry.url)).toEqual([`${siteUrl}/`]);
  });

  it("login page metadata is noindex", () => {
    expect(loginMetadata.robots).toMatchObject({ index: false });
  });
});

describe("web app manifest (ADR-0010)", () => {
  it("installs an app that opens on the login, with icons that exist", () => {
    const { start_url, display, icons = [] } = manifest();
    expect({ start_url, display }).toEqual({ start_url: "/login", display: "standalone" });
    expect(icons.map(({ sizes, purpose }) => [sizes, purpose])).toEqual([
      ["192x192", undefined],
      ["512x512", undefined],
      ["512x512", "maskable"],
    ]);
    for (const { src } of icons) expect(existsSync(`public${src}`)).toBe(true);
  });
});
