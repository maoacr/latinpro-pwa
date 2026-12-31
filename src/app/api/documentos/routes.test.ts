// @vitest-environment node
import type { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({ anySession: vi.fn(), documentUrl: vi.fn(), deleteLeftoverFiles: vi.fn() }));
vi.mock("@/lib/auth/role-session", () => ({ anySession: mocks.anySession }));
vi.mock("@/lib/documents/data", () => ({ documentUrl: mocks.documentUrl }));
vi.mock("@/lib/documents/store", () => ({ deleteLeftoverFiles: mocks.deleteLeftoverFiles }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => "admin" }));

import { GET } from "./[id]/route";
import { POST } from "./limpieza/route";

const ID = "33333333-3333-4333-8333-333333333333";
const SECRET = "a-secret-of-the-tests";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "public");
  vi.stubEnv("VAPID_PRIVATE_KEY", "private");
  vi.stubEnv("VAPID_SUBJECT", "mailto:avisos@example.com");
  vi.stubEnv("CRON_SECRET", SECRET);
  mocks.anySession.mockReset().mockResolvedValue({ supabase: "client", userId: "u1", role: "coach" });
  mocks.documentUrl.mockReset().mockResolvedValue("https://storage.test/signed");
  mocks.deleteLeftoverFiles.mockReset().mockResolvedValue({ files: 3 });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const open = (id: string) => GET({} as NextRequest, { params: Promise.resolve({ id }) });

describe("GET /api/documentos/[id]", () => {
  it("redirects to the short-lived link, read with the session of who asks and never cached", async () => {
    const response = await open(ID);
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://storage.test/signed");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(mocks.documentUrl).toHaveBeenCalledExactlyOnceWith("client", ID);
  });

  it("is a 404 for one that is not hers, without a session, with another address and on a failure", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.documentUrl.mockResolvedValueOnce(null);
    expect((await open(ID)).status).toBe(404);
    mocks.anySession.mockResolvedValueOnce(null);
    expect((await open(ID)).status).toBe(404);
    expect((await open("1 or 1=1")).status).toBe(404);
    mocks.documentUrl.mockRejectedValueOnce(new Error("documents: 500"));
    const failed = await open(ID);
    expect([failed.status, await failed.text()]).toEqual([404, ""]);
  });
});

describe("POST /api/documentos/limpieza", () => {
  const clean = (authorization?: string) =>
    POST(new Request("https://app.test", { method: "POST", headers: authorization ? { authorization } : {} }));

  it("cleans for who has the secret, and for nobody else", async () => {
    expect(await (await clean(`Bearer ${SECRET}`)).json()).toEqual({ files: 3 });
    mocks.deleteLeftoverFiles.mockClear();
    for (const header of [undefined, SECRET, `Bearer ${"x".repeat(SECRET.length)}`]) {
      expect((await clean(header)).status).toBe(401);
    }
    vi.stubEnv("CRON_SECRET", "");
    expect((await clean("Bearer ")).status).toBe(503);
    expect(mocks.deleteLeftoverFiles).not.toHaveBeenCalled();
  });
});
