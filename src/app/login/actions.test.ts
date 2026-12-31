import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * The login action with every collaborator mocked: Supabase clients, the
 * login_attempts repository, the profile lookup, request headers and redirect.
 */

const mocks = vi.hoisted(() => {
  const serverClient = {
    auth: {
      signInWithPassword: vi.fn(),
      signOut: vi.fn(),
    },
  };
  const adminClient = { tag: "service-role" };
  return {
    serverClient,
    adminClient,
    createServerClient: vi.fn(async () => serverClient),
    createAdminClient: vi.fn(() => adminClient),
    fetchRecentAttempts: vi.fn(),
    recordAttempt: vi.fn(),
    loadLockoutConfig: vi.fn(),
    fetchAccountState: vi.fn(),
    fetchOnboardingState: vi.fn(),
    headers: vi.fn(async () => new Headers({ "x-forwarded-for": "203.0.113.9" })),
    deleteCookie: vi.fn(),
    redirect: vi.fn((to: string) => {
      throw Object.assign(new Error("NEXT_REDIRECT"), { digest: `NEXT_REDIRECT;${to}` });
    }),
  };
});

vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createServerClient }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: mocks.createAdminClient }));
vi.mock("@/lib/auth/login-attempts", () => ({
  fetchRecentAttempts: mocks.fetchRecentAttempts,
  recordAttempt: mocks.recordAttempt,
}));
vi.mock("@/lib/auth/account", () => ({ fetchAccountState: mocks.fetchAccountState }));
vi.mock("@/lib/onboarding/state", () => ({ fetchOnboardingState: mocks.fetchOnboardingState }));
vi.mock("@/lib/catalog/lockout-settings", () => ({
  loadLockoutConfig: mocks.loadLockoutConfig,
}));
vi.mock("next/headers", () => ({ headers: mocks.headers, cookies: async () => ({ delete: mocks.deleteCookie }) }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

import { login, logout } from "@/app/login/actions";
import { IMAGE_LATER_COOKIE } from "@/lib/image-use/later";
import { lockoutConfig } from "@/lib/auth/lockout-config";

const PASSWORD = "SECRET-1234567890";
const USER_ID = "00000000-0000-4000-8000-000000000001";

function recent(minutesAgo: number[], success = false) {
  const now = Date.now();
  return minutesAgo.map((m) => ({ at: new Date(now - m * 60_000).toISOString(), success }));
}

function signInOk() {
  mocks.serverClient.auth.signInWithPassword.mockResolvedValue({
    data: { user: { id: USER_ID } },
    error: null,
  });
}

function signInInvalid() {
  mocks.serverClient.auth.signInWithPassword.mockResolvedValue({
    data: { user: null },
    error: { status: 400, code: "invalid_credentials", message: "Invalid login credentials" },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.fetchRecentAttempts.mockResolvedValue({ usernameAttempts: [], ipAttempts: [] });
  mocks.loadLockoutConfig.mockResolvedValue({ ...lockoutConfig });
  mocks.recordAttempt.mockResolvedValue(undefined);
  mocks.fetchOnboardingState.mockResolvedValue({ consentsOk: true, personalDataDone: true });
  mocks.serverClient.auth.signOut.mockResolvedValue({ error: null });
  mocks.headers.mockResolvedValue(new Headers({ "x-forwarded-for": "203.0.113.9" }));
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("login action (S4)", () => {
  it.each([
    ["missing fields", {}],
    ["empty username", { username: "", password: "1234567890" }],
    ["empty password", { username: "mariagomezp", password: "" }],
    ["whitespace-only username", { username: "   ", password: "1234567890" }],
    ["whitespace-only password", { username: "mariagomezp", password: "  \t " }],
    ["non-string values", { username: 42, password: ["x"] }],
    ["not an object", "mariagomezp:1234567890"],
    ["null", null],
  ])("rejects %s as invalid without touching Supabase", async (_case, input) => {
    await expect(login(input)).resolves.toEqual({ status: "invalid" });
    expect(mocks.fetchRecentAttempts).not.toHaveBeenCalled();
    expect(mocks.serverClient.auth.signInWithPassword).not.toHaveBeenCalled();
    expect(mocks.recordAttempt).not.toHaveBeenCalled();
  });

  it("normalizes the username, signs in with the internal email and redirects by role", async () => {
    signInOk();
    mocks.fetchAccountState.mockResolvedValue({ role: "coach", status: "active" });

    await expect(
      login({ username: "  AnaPrueba ", password: " 1234567890 " }),
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(mocks.fetchRecentAttempts).toHaveBeenCalledWith(
      mocks.adminClient,
      { username: "anaprueba", ip: "203.0.113.9", since: expect.any(Date) },
      lockoutConfig,
    );
    expect(mocks.serverClient.auth.signInWithPassword).toHaveBeenCalledWith({
      email: "anaprueba@usuarios.somoslatinpro.com",
      password: "1234567890",
    });
    expect(mocks.fetchAccountState).toHaveBeenCalledWith(mocks.serverClient, USER_ID);
    expect(mocks.recordAttempt).toHaveBeenCalledTimes(1);
    expect(mocks.recordAttempt).toHaveBeenCalledWith(mocks.adminClient, {
      username: "anaprueba",
      ip: "203.0.113.9",
      success: true,
    });
    expect(mocks.redirect).toHaveBeenCalledWith("/entrenador");
    // Whoever postponed the question about her photos is asked again (ADR-0040).
    expect(mocks.deleteCookie).toHaveBeenCalledWith(IMAGE_LATER_COOKIE);
    expect(mocks.serverClient.auth.signOut).not.toHaveBeenCalled();
  });

  it.each([
    ["admin", "/admin"],
    ["coach", "/entrenador"],
    ["athlete", "/deportista"],
  ] as const)("redirects %s to %s", async (role, home) => {
    signInOk();
    mocks.fetchAccountState.mockResolvedValue({ role, status: "active" });
    await expect(login({ username: "ana", password: "1234567890" })).rejects.toThrow(
      "NEXT_REDIRECT",
    );
    expect(mocks.redirect).toHaveBeenCalledWith(home);
  });

  it("returns the generic invalid message and records a failure on wrong credentials", async () => {
    signInInvalid();
    await expect(login({ username: "mariagomezp", password: PASSWORD })).resolves.toEqual({
      status: "invalid",
    });
    expect(mocks.recordAttempt).toHaveBeenCalledWith(mocks.adminClient, {
      username: "mariagomezp",
      ip: "203.0.113.9",
      success: false,
    });
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("treats a username outside the username format as invalid without calling Supabase Auth", async () => {
    await expect(login({ username: "maria.gomez", password: PASSWORD })).resolves.toEqual({
      status: "invalid",
    });
    expect(mocks.serverClient.auth.signInWithPassword).not.toHaveBeenCalled();
    expect(mocks.recordAttempt).toHaveBeenCalledWith(mocks.adminClient, {
      username: "maria.gomez",
      ip: "203.0.113.9",
      success: false,
    });
  });

  it("returns locked with minutes before calling Supabase Auth when the username is locked", async () => {
    mocks.fetchRecentAttempts.mockResolvedValue({
      usernameAttempts: recent([0, 0, 0, 0, 0]),
      ipAttempts: [],
    });
    await expect(login({ username: "mariagomezp", password: PASSWORD })).resolves.toEqual({
      status: "locked",
      minutes: 15,
    });
    expect(mocks.serverClient.auth.signInWithPassword).not.toHaveBeenCalled();
    expect(mocks.recordAttempt).toHaveBeenCalledWith(mocks.adminClient, {
      username: "mariagomezp",
      ip: "203.0.113.9",
      success: false,
    });
  });

  it("returns locked when the IP is locked (30 failures, S5)", async () => {
    mocks.fetchRecentAttempts.mockResolvedValue({
      usernameAttempts: [],
      ipAttempts: recent(Array.from({ length: 30 }, (_, i) => i * 0.25)),
    });
    await expect(login({ username: "otra", password: PASSWORD })).resolves.toEqual({
      status: "locked",
      minutes: 8,
    });
    expect(mocks.serverClient.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("does not lock an IP with 5 failures from other usernames (S5)", async () => {
    mocks.fetchRecentAttempts.mockResolvedValue({
      usernameAttempts: [],
      ipAttempts: recent([0, 1, 2, 3, 4]),
    });
    signInInvalid();
    await expect(login({ username: "otra", password: PASSWORD })).resolves.toEqual({
      status: "invalid",
    });
    expect(mocks.serverClient.auth.signInWithPassword).toHaveBeenCalledTimes(1);
  });

  it("returns locked on the failure that reaches the IP limit (30th failure)", async () => {
    mocks.fetchRecentAttempts.mockResolvedValue({
      usernameAttempts: [],
      ipAttempts: recent(Array.from({ length: 29 }, () => 0)),
    });
    signInInvalid();
    await expect(login({ username: "otra", password: PASSWORD })).resolves.toEqual({
      status: "locked",
      minutes: 15,
    });
    expect(mocks.serverClient.auth.signInWithPassword).toHaveBeenCalledTimes(1);
  });

  it("returns locked on the failure that reaches the limit (5th wrong password)", async () => {
    mocks.fetchRecentAttempts.mockResolvedValue({
      usernameAttempts: recent([0, 0, 0, 0]),
      ipAttempts: [],
    });
    signInInvalid();
    await expect(login({ username: "mariagomezp", password: PASSWORD })).resolves.toEqual({
      status: "locked",
      minutes: 15,
    });
    expect(mocks.serverClient.auth.signInWithPassword).toHaveBeenCalledTimes(1);
  });

  it.each(["inactive", "retired"] as const)(
    "signs out a %s account, records a failure and returns inactive",
    async (status) => {
      signInOk();
      mocks.fetchAccountState.mockResolvedValue({ role: "athlete", status });
      await expect(login({ username: "ana", password: "1234567890" })).resolves.toEqual({
        status: "inactive",
      });
      expect(mocks.serverClient.auth.signOut).toHaveBeenCalledTimes(1);
      expect(mocks.recordAttempt).toHaveBeenCalledWith(mocks.adminClient, {
        username: "ana",
        ip: "203.0.113.9",
        success: false,
      });
      expect(mocks.redirect).not.toHaveBeenCalled();
    },
  );

  it("signs out and returns invalid when the account has no profile", async () => {
    signInOk();
    mocks.fetchAccountState.mockResolvedValue(null);
    await expect(login({ username: "ana", password: "1234567890" })).resolves.toEqual({
      status: "invalid",
    });
    expect(mocks.serverClient.auth.signOut).toHaveBeenCalledTimes(1);
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("records a null IP when the request has none", async () => {
    mocks.headers.mockResolvedValue(new Headers());
    signInInvalid();
    await login({ username: "ana", password: PASSWORD });
    expect(mocks.fetchRecentAttempts).toHaveBeenCalledWith(
      mocks.adminClient,
      { username: "ana", ip: null, since: expect.any(Date) },
      lockoutConfig,
    );
    expect(mocks.recordAttempt).toHaveBeenCalledWith(mocks.adminClient, {
      username: "ana",
      ip: null,
      success: false,
    });
  });

  it("returns unavailable when the Supabase env is missing", async () => {
    mocks.createAdminClient.mockImplementationOnce(() => {
      throw new Error("Missing environment variable SUPABASE_SERVICE_ROLE_KEY");
    });
    await expect(login({ username: "ana", password: PASSWORD })).resolves.toEqual({
      status: "unavailable",
    });
    expect(mocks.serverClient.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("fails closed (unavailable) when the attempts cannot be read", async () => {
    mocks.fetchRecentAttempts.mockRejectedValue(new Error("db down"));
    await expect(login({ username: "ana", password: PASSWORD })).resolves.toEqual({
      status: "unavailable",
    });
    expect(mocks.serverClient.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("returns unavailable without recording when Supabase Auth fails (not a credential error)", async () => {
    mocks.serverClient.auth.signInWithPassword.mockResolvedValue({
      data: { user: null },
      error: { status: 503, message: "Service unavailable" },
    });
    await expect(login({ username: "ana", password: PASSWORD })).resolves.toEqual({
      status: "unavailable",
    });
    expect(mocks.recordAttempt).not.toHaveBeenCalled();
  });

  it.each([
    ["without the current consents", { consentsOk: false, personalDataDone: false }, "/bienvenida/terminos"],
    ["with the consents but no personal data", { consentsOk: true, personalDataDone: false }, "/bienvenida/datos"],
  ] as const)("sends an athlete %s to %s (S9)", async (_case, state, target) => {
    signInOk();
    mocks.fetchAccountState.mockResolvedValue({ role: "athlete", status: "active" });
    mocks.fetchOnboardingState.mockResolvedValue(state);

    await expect(login({ username: "mariagomezp", password: PASSWORD })).rejects.toThrow("NEXT_REDIRECT");

    expect(mocks.redirect).toHaveBeenCalledWith(target);
  });

  it.each(["admin", "coach"] as const)(
    "sends %s without consents to the terms, and personal data never blocks her (S9)",
    async (role) => {
      signInOk();
      mocks.fetchAccountState.mockResolvedValue({ role, status: "active" });
      mocks.fetchOnboardingState.mockResolvedValue({ consentsOk: false, personalDataDone: false });

      await expect(login({ username: "mariagomezp", password: PASSWORD })).rejects.toThrow("NEXT_REDIRECT");

      expect(mocks.redirect).toHaveBeenCalledWith("/bienvenida/terminos");

      mocks.redirect.mockClear();
      mocks.fetchOnboardingState.mockResolvedValue({ consentsOk: true, personalDataDone: false });

      await expect(login({ username: "mariagomezp", password: PASSWORD })).rejects.toThrow("NEXT_REDIRECT");

      expect(mocks.redirect).toHaveBeenCalledWith(role === "admin" ? "/admin" : "/entrenador");
    },
  );

  it("signs out and shows the unavailable error when the onboarding state cannot be read (S9)", async () => {
    signInOk();
    mocks.fetchAccountState.mockResolvedValue({ role: "athlete", status: "active" });
    mocks.fetchOnboardingState.mockRejectedValue(new Error("current_consents_ok: 42501"));

    await expect(login({ username: "mariagomezp", password: PASSWORD })).resolves.toEqual({
      status: "unavailable",
    });
    expect(mocks.serverClient.auth.signOut).toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("still redirects when recording a success fails", async () => {
    signInOk();
    mocks.fetchAccountState.mockResolvedValue({ role: "admin", status: "active" });
    mocks.recordAttempt.mockRejectedValue(new Error("insert failed"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(login({ username: "ana", password: PASSWORD })).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.redirect).toHaveBeenCalledWith("/admin");
  });

  it("never logs the password", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => {}),
    );
    signInInvalid();
    mocks.recordAttempt.mockRejectedValue(new Error("insert failed"));
    await login({ username: "mariagomezp", password: PASSWORD });
    await login({ username: "", password: PASSWORD });
    mocks.fetchRecentAttempts.mockRejectedValue(new Error("db down"));
    await login({ username: "mariagomezp", password: PASSWORD });

    for (const spy of spies) {
      for (const call of spy.mock.calls) {
        expect(JSON.stringify(call)).not.toContain(PASSWORD);
      }
    }
    for (const call of mocks.recordAttempt.mock.calls) {
      expect(JSON.stringify(call)).not.toContain(PASSWORD);
    }
  });
});

describe("login action with the lockout settings (S6, ADR-0036)", () => {
  const custom = { usernameMaxAttempts: 2, ipMaxAttempts: 3, windowMinutes: 60 };

  it("loads the config once with the service-role client and uses its window and limits", async () => {
    mocks.loadLockoutConfig.mockResolvedValue(custom);
    signInInvalid();
    const before = Date.now();
    await login({ username: "ana", password: PASSWORD });

    expect(mocks.loadLockoutConfig).toHaveBeenCalledTimes(1);
    expect(mocks.loadLockoutConfig).toHaveBeenCalledWith(mocks.adminClient);
    expect(mocks.fetchRecentAttempts).toHaveBeenCalledWith(
      mocks.adminClient,
      { username: "ana", ip: "203.0.113.9", since: expect.any(Date) },
      custom,
    );
    const since = (mocks.fetchRecentAttempts.mock.calls[0][1] as { since: Date }).since;
    const windowMs = before - since.getTime();
    expect(windowMs).toBeGreaterThan(59 * 60_000);
    expect(windowMs).toBeLessThanOrEqual(60 * 60_000);
  });

  it("locks before Supabase Auth with the loaded username limit and window", async () => {
    mocks.loadLockoutConfig.mockResolvedValue(custom);
    mocks.fetchRecentAttempts.mockResolvedValue({
      usernameAttempts: recent([0, 0]),
      ipAttempts: [],
    });
    await expect(login({ username: "ana", password: PASSWORD })).resolves.toEqual({
      status: "locked",
      minutes: 60,
    });
    expect(mocks.serverClient.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("locks on the failure that reaches the loaded limit", async () => {
    mocks.loadLockoutConfig.mockResolvedValue(custom);
    mocks.fetchRecentAttempts.mockResolvedValue({ usernameAttempts: recent([0]), ipAttempts: [] });
    signInInvalid();
    await expect(login({ username: "ana", password: PASSWORD })).resolves.toEqual({
      status: "locked",
      minutes: 60,
    });
    expect(mocks.serverClient.auth.signInWithPassword).toHaveBeenCalledTimes(1);
  });

  it("does not lock 5 failures when the loaded username limit is higher", async () => {
    mocks.loadLockoutConfig.mockResolvedValue({ ...lockoutConfig, usernameMaxAttempts: 8 });
    mocks.fetchRecentAttempts.mockResolvedValue({
      usernameAttempts: recent([0, 0, 0, 0, 0]),
      ipAttempts: [],
    });
    signInInvalid();
    await expect(login({ username: "ana", password: PASSWORD })).resolves.toEqual({
      status: "invalid",
    });
    expect(mocks.serverClient.auth.signInWithPassword).toHaveBeenCalledTimes(1);
  });
});

describe("logout action (S4)", () => {
  it("signs out and redirects to /login", async () => {
    await expect(logout()).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.serverClient.auth.signOut).toHaveBeenCalledTimes(1);
    expect(mocks.redirect).toHaveBeenCalledWith("/login");
  });

  it("still redirects to /login when the session is already gone", async () => {
    mocks.serverClient.auth.signOut.mockRejectedValue(new Error("no session"));
    await expect(logout()).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.redirect).toHaveBeenCalledWith("/login");
  });
});
