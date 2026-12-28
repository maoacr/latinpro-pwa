import { describe, expect, it } from "vitest";

import { resolveAccess } from "./access";

describe("resolveAccess (S4 route protection)", () => {
  it("lets anyone through public routes", () => {
    for (const pathname of ["/", "/sesion-expirada", "/robots.txt"]) {
      expect(resolveAccess({ pathname, session: { kind: "none" } })).toEqual({ action: "allow" });
      expect(
        resolveAccess({ pathname, session: { kind: "user", role: "athlete", active: true } }),
      ).toEqual({ action: "allow" });
    }
  });

  it("sends unauthenticated visitors of private routes to /login", () => {
    for (const pathname of ["/admin", "/entrenador/x", "/deportista"]) {
      expect(resolveAccess({ pathname, session: { kind: "none" } })).toEqual({
        action: "redirect",
        to: "/login",
      });
    }
  });

  it("sends a private route with an expired session to the session expired page", () => {
    expect(resolveAccess({ pathname: "/admin", session: { kind: "expired" } })).toEqual({
      action: "redirect",
      to: "/sesion-expirada",
    });
  });

  it("lets an expired session reach /login (it simply logs in again)", () => {
    expect(resolveAccess({ pathname: "/login", session: { kind: "expired" } })).toEqual({
      action: "allow",
    });
  });

  it("signs out inactive accounts and sends them to /login", () => {
    expect(
      resolveAccess({
        pathname: "/deportista",
        session: { kind: "user", role: "athlete", active: false },
      }),
    ).toEqual({ action: "redirect", to: "/login", signOut: true });
    expect(
      resolveAccess({ pathname: "/login", session: { kind: "user", role: "athlete", active: false } }),
    ).toEqual({ action: "allow", signOut: true });
  });

  it("lets each role into its own area", () => {
    expect(
      resolveAccess({ pathname: "/admin", session: { kind: "user", role: "admin", active: true } }),
    ).toEqual({ action: "allow" });
    expect(
      resolveAccess({
        pathname: "/entrenador",
        session: { kind: "user", role: "coach", active: true },
      }),
    ).toEqual({ action: "allow" });
    expect(
      resolveAccess({
        pathname: "/deportista/pagos",
        session: { kind: "user", role: "athlete", active: true },
      }),
    ).toEqual({ action: "allow" });
  });

  it("sends a user in another role's area to her own home", () => {
    expect(
      resolveAccess({ pathname: "/admin", session: { kind: "user", role: "athlete", active: true } }),
    ).toEqual({ action: "redirect", to: "/deportista" });
    expect(
      resolveAccess({
        pathname: "/deportista",
        session: { kind: "user", role: "coach", active: true },
      }),
    ).toEqual({ action: "redirect", to: "/entrenador" });
    expect(
      resolveAccess({
        pathname: "/entrenador",
        session: { kind: "user", role: "admin", active: true },
      }),
    ).toEqual({ action: "redirect", to: "/admin" });
  });

  it("sends an authenticated user visiting /login to her home", () => {
    expect(
      resolveAccess({ pathname: "/login", session: { kind: "user", role: "coach", active: true } }),
    ).toEqual({ action: "redirect", to: "/entrenador" });
  });
});
