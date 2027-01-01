// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { createAdminClient } from "@/lib/supabase/admin";

import { connectJobs } from "./connect";

const SECRET = "a-secret-of-the-tests";
const rpc = vi.fn();
const admin = { rpc } as unknown as ReturnType<typeof createAdminClient>;

beforeEach(() => {
  vi.stubEnv("CRON_SECRET", SECRET);
  rpc.mockReset().mockResolvedValue({ error: null });
});
afterEach(() => vi.unstubAllEnvs());

describe("connectJobs (ADR-0028)", () => {
  it("tells the database where the app is, without the keys of the phone notices", async () => {
    vi.stubEnv("VAPID_PRIVATE_KEY", "");
    await connectJobs(admin);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("connect_notice_sender", {
      p_url: "http://localhost:3000/api/avisos",
      p_secret: SECRET,
    });
  });

  it.each(["", "short"])("does nothing with %j as the secret", async (secret) => {
    vi.stubEnv("CRON_SECRET", secret);
    await connectJobs(admin);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("fails with the code alone", async () => {
    rpc.mockResolvedValue({ error: { code: "57014", message: SECRET } });
    await expect(connectJobs(admin)).rejects.toThrow(/^connect_notice_sender: 57014$/);
  });
});
