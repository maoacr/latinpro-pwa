// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { deleteExpiredReceipts } = vi.hoisted(() => ({ deleteExpiredReceipts: vi.fn() }));
vi.mock("@/lib/payments/receipt-retention", () => ({ deleteExpiredReceipts }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => "admin" }));

import { POST } from "./route";

const SECRET = "a-secret-of-the-tests";
const call = (authorization?: string) =>
  POST(new Request("https://app.test", { method: "POST", headers: authorization ? { authorization } : {} }));

beforeEach(() => {
  // Only the secret of the jobs: no keys of the phone notices.
  vi.stubEnv("VAPID_PRIVATE_KEY", "");
  vi.stubEnv("CRON_SECRET", SECRET);
  deleteExpiredReceipts.mockReset().mockResolvedValue({ receipts: 3 });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("POST /api/pagos/limpieza", () => {
  it("deletes for who has the secret, without the keys of the phone notices", async () => {
    const response = await call(`Bearer ${SECRET}`);
    expect([response.status, await response.json()]).toEqual([200, { receipts: 3 }]);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(deleteExpiredReceipts).toHaveBeenCalledExactlyOnceWith("admin");
  });

  it("deletes for nobody else", async () => {
    for (const header of [undefined, SECRET, `Bearer ${"x".repeat(SECRET.length)}`]) {
      expect((await call(header)).status).toBe(401);
    }
    for (const weak of ["", "short"]) {
      vi.stubEnv("CRON_SECRET", weak);
      expect((await call(`Bearer ${weak}`)).status).toBe(503);
    }
    expect(deleteExpiredReceipts).not.toHaveBeenCalled();
  });

  it("answers an error without saying which receipt", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    deleteExpiredReceipts.mockRejectedValue(new Error("remove from receipts: StorageApiError"));
    const response = await call(`Bearer ${SECRET}`);
    expect([response.status, await response.text()]).toEqual([500, ""]);
    expect(console.error).toHaveBeenCalledExactlyOnceWith("receipt retention: remove from receipts: StorageApiError");
  });
});
