// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "./route";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => "admin" }));
vi.mock("@/lib/notices/web-push", () => ({ webPushDeliver: () => "deliver" }));
const { sendWaitingNotices } = vi.hoisted(() => ({ sendWaitingNotices: vi.fn() }));
vi.mock("@/lib/notices/sender", () => ({ sendWaitingNotices }));

const SECRET = "a-secret-of-the-tests";
const call = (authorization?: string) =>
  POST(new Request("https://app.test/api/avisos", { method: "POST", headers: authorization ? { authorization } : {} }));

describe("POST /api/avisos", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "public");
    vi.stubEnv("VAPID_PRIVATE_KEY", "private");
    vi.stubEnv("VAPID_SUBJECT", "mailto:avisos@example.com");
    vi.stubEnv("CRON_SECRET", SECRET);
    sendWaitingNotices.mockReset().mockResolvedValue({ sent: 2, no_device: 0, failed: 0, retry: 0 });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("sends what is waiting for who has the secret", async () => {
    const response = await call(`Bearer ${SECRET}`);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ sent: 2 });
    expect(sendWaitingNotices).toHaveBeenCalledWith("admin", "deliver");
  });

  it.each([undefined, "", "Bearer ", `Bearer ${SECRET}x`, `Bearer ${"x".repeat(SECRET.length)}`, SECRET])(
    "refuses %s",
    async (header) => {
      expect((await call(header)).status).toBe(401);
      expect(sendWaitingNotices).not.toHaveBeenCalled();
    },
  );

  it("is closed where the keys are not set, whatever it is asked with", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer ")).status).toBe(503);
    expect(sendWaitingNotices).not.toHaveBeenCalled();
  });

  it("answers an error without details", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    sendWaitingNotices.mockRejectedValue(new Error("claim_notices: 42501"));
    const response = await call(`Bearer ${SECRET}`);
    expect(response.status).toBe(500);
    expect(await response.text()).toBe("");
    log.mockRestore();
  });
});
