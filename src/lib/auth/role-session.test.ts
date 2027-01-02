// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AppRole } from "./roles";

type Account = { userId: string; data: { role: AppRole; status: string } | null } | null;
const mocks = vi.hoisted(() => ({ claimed: "sofia" as string | null, verified: null as unknown }));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`);
  },
}));
vi.mock("./session", () => ({
  openSession: async () => ({ supabase: "client", claimed: mocks.claimed, verified: Promise.resolve(mocks.verified) }),
}));

import { anySession, roleData, roleSession } from "./role-session";

const is = (role: AppRole, status = "active"): Account => ({ userId: "sofia", data: { role, status } });
const load = vi.fn(async () => "data");

describe("roleData", () => {
  beforeEach(() => {
    load.mockClear();
    mocks.claimed = "sofia";
  });

  it("gives the data to an active account of the role", async () => {
    mocks.verified = is("athlete");
    expect(await roleData("athlete", load)).toBe("data");
    expect(load).toHaveBeenCalledExactlyOnceWith({ supabase: "client", userId: "sofia" });
  });

  it.each<[string, Account, string]>([
    ["without a session", null, "/sesion-expirada"],
    ["deactivated", is("athlete", "inactive"), "/login"],
    ["without a profile", { userId: "sofia", data: null }, "/login"],
    ["of another role", is("coach"), "/entrenador"],
  ])("gives nothing to an account %s", async (_, account, way) => {
    mocks.verified = account;
    await expect(roleData("athlete", load)).rejects.toThrow(`redirect ${way}`);
    await expect(roleSession("athlete", { redirectAway: true })).rejects.toThrow(`redirect ${way}`);
    expect(await roleSession("athlete", { redirectAway: false })).toBeNull();
  });

  it("asks for nothing when nobody says who she is", async () => {
    mocks.claimed = null;
    mocks.verified = null;
    await expect(roleData("athlete", load)).rejects.toThrow("redirect /sesion-expirada");
    expect(load).not.toHaveBeenCalled();
  });

  it("an error of the read is hers only when the account is right", async () => {
    const failed = async () => Promise.reject(new Error("plans: 500"));
    mocks.verified = is("athlete");
    await expect(roleData("athlete", failed)).rejects.toThrow("plans: 500");
    mocks.verified = is("athlete", "inactive");
    await expect(roleData("athlete", failed)).rejects.toThrow("redirect /login");
  });
});

describe("anySession", () => {
  it("is any role, but active", async () => {
    mocks.verified = is("coach");
    expect(await anySession()).toEqual({ supabase: "client", userId: "sofia", role: "coach" });
    mocks.verified = is("coach", "inactive");
    expect(await anySession()).toBeNull();
  });
});
