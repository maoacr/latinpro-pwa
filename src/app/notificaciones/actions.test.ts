// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { revalidatePath, session, admin, chain } = vi.hoisted(() => {
  const answer = { error: null as { code: string } | null };
  const chain = {
    answer,
    upsert: vi.fn(async () => answer),
    delete: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    then: (resolve: (value: unknown) => void) => resolve(answer),
  };
  return {
    chain,
    revalidatePath: vi.fn(),
    session: vi.fn(),
    admin: { from: vi.fn(() => chain), rpc: vi.fn(async () => ({ error: null as { code: string } | null })) },
  };
});
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("@/lib/auth/role-session", () => ({ anySession: session }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => admin }));

const { markNoticesReadAction, removeDeviceAction, saveDeviceAction } = await import("./actions");

const SECRET = "a-secret-of-the-tests";
const endpoint = "https://fcm.googleapis.com/abc";
const device = { endpoint, keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } };
const ID = "3f0e8c1a-1111-4222-8333-444455556666";
const own = { rpc: vi.fn(async () => ({ error: null as { code: string } | null })) };

beforeEach(() => {
  vi.clearAllMocks();
  chain.answer.error = null;
  vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "public");
  vi.stubEnv("VAPID_PRIVATE_KEY", "private");
  vi.stubEnv("VAPID_SUBJECT", "mailto:avisos@example.com");
  vi.stubEnv("CRON_SECRET", SECRET);
  session.mockResolvedValue({ supabase: own, userId: "sofia", role: "athlete" });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.unstubAllEnvs());

describe("saveDeviceAction", () => {
  it("saves the device for the signed-in person and connects the sender", async () => {
    expect(await saveDeviceAction({ ...device, profileId: "laura" })).toEqual({ status: "saved" });
    expect(chain.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ profile_id: "sofia", endpoint, p256dh: device.keys.p256dh, auth: device.keys.auth }),
      { onConflict: "endpoint" },
    );
    expect(admin.rpc).toHaveBeenCalledWith("connect_notice_sender", {
      p_url: "http://localhost:3000/api/avisos",
      p_secret: SECRET,
    });
  });

  it.each([
    ["without a session", () => session.mockResolvedValue(null)],
    ["without keys to send with", () => vi.stubEnv("VAPID_PRIVATE_KEY", "")],
  ])("does nothing %s", async (_, arrange) => {
    arrange();
    expect(await saveDeviceAction(device)).toEqual({ status: "error" });
    expect(admin.from).not.toHaveBeenCalled();
  });

  it("refuses an address that is not of a push service", async () => {
    expect(await saveDeviceAction({ ...device, endpoint: "https://evil.test/abc" })).toEqual({ status: "error" });
    expect(session).not.toHaveBeenCalled();
  });

  it("logs neither the address nor the secret", async () => {
    chain.answer.error = { code: "23505" };
    expect(await saveDeviceAction(device)).toEqual({ status: "error" });
    expect(vi.mocked(console.error).mock.calls).toEqual([["saveDevice: push_subscriptions: 23505"]]);
  });
});

describe("removeDeviceAction", () => {
  it("removes only her own device", async () => {
    expect(await removeDeviceAction(endpoint)).toEqual({ status: "saved" });
    expect(chain.eq.mock.calls).toEqual([
      ["profile_id", "sofia"],
      ["endpoint", endpoint],
    ]);
  });
});

describe("markNoticesReadAction", () => {
  it.each([
    [[ID], { p_ids: [ID] }],
    [null, {}],
  ])("marks %j as herself, and refreshes the bell", async (ids, args) => {
    expect(await markNoticesReadAction(ids)).toEqual({ status: "saved" });
    expect(own.rpc).toHaveBeenCalledWith("mark_notices_read", args);
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it.each([undefined, [], ["x"], "all"])("refuses %j", async (ids) => {
    expect(await markNoticesReadAction(ids)).toEqual({ status: "error" });
    expect(own.rpc).not.toHaveBeenCalled();
  });
});
