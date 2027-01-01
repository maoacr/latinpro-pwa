import { describe, expect, it } from "vitest";

import { type SessionState, resolveAccess } from "./access";

/** Active user who finished the onboarding (consents current, personal data done, plan chosen). */
function user(
  role: "admin" | "coach" | "athlete",
  onboarding: { guardianChange?: "ask" | "later"; consentsOk: boolean; imagePending?: boolean; personalDataDone: boolean; planPending?: boolean } = {
    consentsOk: true,
    personalDataDone: true,
  },
): Extract<SessionState, { kind: "user" }> {
  return { kind: "user", role, active: true, imagePending: false, planPending: false, ...onboarding };
}

describe("resolveAccess (S4 route protection)", () => {
  it("lets anyone through public routes", () => {
    for (const pathname of ["/", "/sesion-expirada", "/robots.txt"]) {
      expect(resolveAccess({ pathname, session: { kind: "none" } })).toEqual({ action: "allow" });
      expect(
        resolveAccess({ pathname, session: user("athlete") }),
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

  it("lets a form of the first login reach its action, whatever is already done (L101)", () => {
    const sessions: SessionState[] = [
      user("athlete"),
      user("athlete", { consentsOk: true, personalDataDone: false }),
      { ...user("athlete"), active: false },
      { kind: "expired" },
      { kind: "none" },
    ];
    for (const session of sessions) {
      expect(resolveAccess({ pathname: "/bienvenida/datos", session, isAction: true })).toEqual({ action: "allow" });
    }
    // Only there: the areas of each role stay closed to a form too.
    expect(resolveAccess({ pathname: "/admin", session: user("athlete"), isAction: true })).toEqual({
      action: "redirect",
      to: "/deportista",
    });
    expect(resolveAccess({ pathname: "/bienvenida/datos", session: user("athlete") })).toEqual({
      action: "redirect",
      to: "/deportista",
    });
  });

  it("signs out inactive accounts and sends them to /login", () => {
    expect(
      resolveAccess({
        pathname: "/deportista",
        session: { ...user("athlete"), active: false },
      }),
    ).toEqual({ action: "redirect", to: "/login", signOut: true });
    expect(
      resolveAccess({ pathname: "/login", session: { ...user("athlete"), active: false } }),
    ).toEqual({ action: "allow", signOut: true });
  });

  it("lets each role into its own area", () => {
    expect(
      resolveAccess({ pathname: "/admin", session: user("admin") }),
    ).toEqual({ action: "allow" });
    expect(
      resolveAccess({
        pathname: "/entrenador",
        session: user("coach"),
      }),
    ).toEqual({ action: "allow" });
    expect(
      resolveAccess({
        pathname: "/deportista/pagos",
        session: user("athlete"),
      }),
    ).toEqual({ action: "allow" });
  });

  it("sends a user in another role's area to her own home", () => {
    expect(
      resolveAccess({ pathname: "/admin", session: user("athlete") }),
    ).toEqual({ action: "redirect", to: "/deportista" });
    expect(
      resolveAccess({
        pathname: "/deportista",
        session: user("coach"),
      }),
    ).toEqual({ action: "redirect", to: "/entrenador" });
    expect(
      resolveAccess({
        pathname: "/entrenador",
        session: user("admin"),
      }),
    ).toEqual({ action: "redirect", to: "/admin" });
  });

  it("sends an authenticated user visiting /login to her home", () => {
    expect(
      resolveAccess({ pathname: "/login", session: user("coach") }),
    ).toEqual({ action: "redirect", to: "/entrenador" });
  });
});

describe("resolveAccess (S9 first-login gate)", () => {
  const noConsents = { consentsOk: false, personalDataDone: false };
  const consentsOnly = { consentsOk: true, personalDataDone: false };

  it("sends every role without current consents to the terms, from any private route or /login", () => {
    for (const role of ["admin", "coach", "athlete"] as const) {
      for (const pathname of ["/admin", "/entrenador/x", "/deportista", "/login", "/bienvenida/datos", "/bienvenida"]) {
        expect(resolveAccess({ pathname, session: user(role, noConsents) })).toEqual({
          action: "redirect",
          to: "/bienvenida/terminos",
        });
      }
    }
  });

  it("shows the terms while the consents are pending", () => {
    for (const role of ["admin", "coach", "athlete"] as const) {
      expect(
        resolveAccess({ pathname: "/bienvenida/terminos", session: user(role, noConsents) }),
      ).toEqual({ action: "allow" });
    }
  });

  it("sends an athlete with consents but without completed personal data to the data steps", () => {
    for (const pathname of ["/deportista", "/deportista/pagos", "/login", "/bienvenida/terminos", "/admin"]) {
      expect(resolveAccess({ pathname, session: user("athlete", consentsOnly) })).toEqual({
        action: "redirect",
        to: "/bienvenida/datos",
      });
    }
    expect(
      resolveAccess({ pathname: "/bienvenida/datos", session: user("athlete", consentsOnly) }),
    ).toEqual({ action: "allow" });
  });

  it("asks an athlete about her photos and videos after the terms and before her data (ADR-0040)", () => {
    const image = "/bienvenida/fotos-y-videos";
    const to = (onboarding: Parameters<typeof user>[1], pathname = "/deportista") =>
      resolveAccess({ pathname, session: user("athlete", onboarding) });
    expect(to({ ...noConsents, imagePending: true })).toEqual({ action: "redirect", to: "/bienvenida/terminos" });
    expect(to({ ...consentsOnly, imagePending: true })).toEqual({ action: "redirect", to: image });
    // Somebody who already uses the app is asked too, and loses nothing.
    expect(to({ consentsOk: true, personalDataDone: true, imagePending: true })).toEqual({ action: "redirect", to: image });
    expect(to({ ...consentsOnly, imagePending: true }, image)).toEqual({ action: "allow" });
    expect(to({ consentsOk: true, personalDataDone: true }, image)).toEqual({ action: "redirect", to: "/deportista" });
  });

  it("another main guardian accepts before anything else, and once left for later holds nobody (L102)", () => {
    const guardian = "/bienvenida/acudiente";
    const done = { consentsOk: true, personalDataDone: true };
    const to = (onboarding: Parameters<typeof user>[1], pathname = "/deportista") =>
      resolveAccess({ pathname, session: user("athlete", onboarding) });
    // Accepting there accepts the current terms too, so they are not asked for twice.
    for (const consentsOk of [true, false]) {
      expect(to({ ...done, consentsOk, guardianChange: "ask" })).toEqual({ action: "redirect", to: guardian });
      expect(to({ ...done, consentsOk, guardianChange: "ask" }, guardian)).toEqual({ action: "allow" });
    }
    expect(to({ ...done, guardianChange: "later" })).toEqual({ action: "allow" });
    expect(to({ ...done, guardianChange: "later" }, guardian)).toEqual({ action: "allow" });
    // Nobody is waiting: it was accepted or taken back.
    expect(to(done, guardian)).toEqual({ action: "redirect", to: "/deportista" });
  });

  it("does not ask coaches and admins for the athlete personal data", () => {
    expect(resolveAccess({ pathname: "/entrenador", session: user("coach", consentsOnly) })).toEqual({
      action: "allow",
    });
    expect(resolveAccess({ pathname: "/admin", session: user("admin", consentsOnly) })).toEqual({
      action: "allow",
    });
    expect(
      resolveAccess({ pathname: "/bienvenida/datos", session: user("coach", consentsOnly) }),
    ).toEqual({ action: "redirect", to: "/entrenador" });
  });

  it("sends a user who completed the onboarding away from /bienvenida to her home", () => {
    for (const pathname of ["/bienvenida", "/bienvenida/terminos", "/bienvenida/datos"]) {
      expect(resolveAccess({ pathname, session: user("athlete") })).toEqual({
        action: "redirect",
        to: "/deportista",
      });
      expect(resolveAccess({ pathname, session: user("admin") })).toEqual({
        action: "redirect",
        to: "/admin",
      });
    }
  });

  it("protects /bienvenida like the private areas", () => {
    expect(resolveAccess({ pathname: "/bienvenida/terminos", session: { kind: "none" } })).toEqual({
      action: "redirect",
      to: "/login",
    });
    expect(resolveAccess({ pathname: "/bienvenida/datos", session: { kind: "expired" } })).toEqual({
      action: "redirect",
      to: "/sesion-expirada",
    });
    expect(
      resolveAccess({
        pathname: "/bienvenida/terminos",
        session: { ...user("athlete", noConsents), active: false },
      }),
    ).toEqual({ action: "redirect", to: "/login", signOut: true });
  });

  it("sends an athlete with her data but without a plan to the plan step, from any private route or /login", () => {
    const noPlan = { consentsOk: true, personalDataDone: true, planPending: true };
    for (const pathname of [
      "/deportista",
      "/deportista/plan",
      "/login",
      "/bienvenida",
      "/bienvenida/terminos",
      "/bienvenida/datos",
      "/admin",
    ]) {
      expect(resolveAccess({ pathname, session: user("athlete", noPlan) })).toEqual({
        action: "redirect",
        to: "/bienvenida/plan",
      });
    }
    expect(resolveAccess({ pathname: "/bienvenida/plan", session: user("athlete", noPlan) })).toEqual({
      action: "allow",
    });
  });

  it("asks for the plan only after the consents and the personal data", () => {
    expect(
      resolveAccess({
        pathname: "/bienvenida/plan",
        session: user("athlete", { consentsOk: false, personalDataDone: false, planPending: true }),
      }),
    ).toEqual({ action: "redirect", to: "/bienvenida/terminos" });
    expect(
      resolveAccess({
        pathname: "/bienvenida/plan",
        session: user("athlete", { consentsOk: true, personalDataDone: false, planPending: true }),
      }),
    ).toEqual({ action: "redirect", to: "/bienvenida/datos" });
  });

  it("sends an athlete with a plan (or nothing to choose) away from the plan step", () => {
    expect(resolveAccess({ pathname: "/bienvenida/plan", session: user("athlete") })).toEqual({
      action: "redirect",
      to: "/deportista",
    });
  });

  it("does not ask coaches and admins for a plan", () => {
    const noPlan = { consentsOk: true, personalDataDone: false, planPending: true };
    expect(resolveAccess({ pathname: "/entrenador", session: user("coach", noPlan) })).toEqual({
      action: "allow",
    });
    expect(resolveAccess({ pathname: "/bienvenida/plan", session: user("admin", noPlan) })).toEqual({
      action: "redirect",
      to: "/admin",
    });
  });

  it("offers the notices only to an athlete who finished, and holds nobody there", () => {
    const pathname = "/bienvenida/avisos";
    const noPlan = { consentsOk: true, personalDataDone: true, planPending: true };
    expect(resolveAccess({ pathname, session: user("athlete") })).toEqual({ action: "allow" });
    expect(resolveAccess({ pathname: "/deportista", session: user("athlete") })).toEqual({ action: "allow" });
    expect(resolveAccess({ pathname, session: user("athlete", noPlan) })).toEqual({
      action: "redirect",
      to: "/bienvenida/plan",
    });
    expect(resolveAccess({ pathname, session: user("coach") })).toEqual({ action: "redirect", to: "/entrenador" });
    expect(resolveAccess({ pathname, session: { kind: "none" } })).toEqual({ action: "redirect", to: "/login" });
  });

  it("leaves public pages alone during the onboarding", () => {
    for (const pathname of ["/", "/sesion-expirada"]) {
      expect(resolveAccess({ pathname, session: user("athlete", noConsents) })).toEqual({
        action: "allow",
      });
    }
  });
});
