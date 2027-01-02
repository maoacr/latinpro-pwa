// @vitest-environment node
import { unstable_doesMiddlewareMatch as doesProxyMatch } from "next/experimental/testing/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/proxy", () => ({ updateSession: vi.fn() }));
import { config } from "./proxy";

const AHEAD = { rsc: "1", "next-router-prefetch": "1", "next-router-segment-prefetch": "/_tree" };
const checks = (url: string, headers: Record<string, string> = {}) =>
  // A copy: the helper writes in it.
  doesProxyMatch({ config, nextConfig: {}, url, headers: { ...headers } });

const PRIVATE = ["/admin", "/admin/pagos", "/admin/deportistas/abc", "/entrenador/agenda", "/deportista", "/deportista/plan?x=1"];

describe("what the proxy checks", () => {
  it.each(PRIVATE)("checks the session to open %s", (url) => {
    expect(checks(url)).toBe(true);
    expect(checks(url, { rsc: "1" })).toBe(true);
    expect(checks(url, { rsc: "1", "next-router-state-tree": "x" })).toBe(true);
  });

  it.each(PRIVATE)("does not for the skeleton a link of %s asks for ahead", (url) => {
    expect(checks(url, AHEAD)).toBe(false);
  });

  it("checks when any of the three headers is missing or says something else", () => {
    for (const name of Object.keys(AHEAD)) {
      const others = Object.fromEntries(Object.entries(AHEAD).filter(([header]) => header !== name));
      expect(checks("/admin/pagos", others)).toBe(true);
    }
    expect(checks("/admin/pagos", { ...AHEAD, "next-router-prefetch": "2" })).toBe(true);
    expect(checks("/admin/pagos", { ...AHEAD, rsc: "0" })).toBe(true);
  });

  it("everything else of the app is as before, also ahead", () => {
    for (const url of ["/", "/login", "/bienvenida/plan", "/api/asistencia", "/administrar"]) {
      expect(checks(url)).toBe(true);
      expect(checks(url, AHEAD)).toBe(true);
    }
    for (const url of ["/_next/static/a.js", "/brand/logo.svg", "/favicon.ico"]) expect(checks(url)).toBe(false);
  });
});
