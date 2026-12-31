// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { storage, optimizePdf } = vi.hoisted(() => ({
  storage: { download: vi.fn(), upload: vi.fn() },
  optimizePdf: vi.fn(),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ storage: { from: () => storage } }) }));
vi.mock("@/lib/files/optimize-pdf", () => ({ optimizePdf }));

import { lightenReceipt } from "./receipt-lighten";

const PDF = new TextEncoder().encode("%PDF-1.7 a scan of the receipt");
const LIGHT = new TextEncoder().encode("%PDF-1.7 light");
const PATH = "u1/2031-01-abc.pdf";

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  storage.download.mockReset().mockResolvedValue({ data: new Blob([PDF]), error: null });
  storage.upload.mockReset().mockResolvedValue({ error: null });
  optimizePdf.mockReset().mockResolvedValue(LIGHT);
});

describe("lightenReceipt (ADR-0014)", () => {
  it("leaves the lighter copy in her folder with another name", async () => {
    const copy = await lightenReceipt("u1", PATH);
    expect(copy).toMatch(/^u1\/[0-9a-f-]{36}\.pdf$/);
    expect(storage.upload).toHaveBeenCalledExactlyOnceWith(copy, LIGHT, { contentType: "application/pdf", upsert: false });
  });

  it.each(["u1/2031-01-abc.webp", "u2/2031-01-abc.pdf"])("does not even open %s", async (path) => {
    expect(await lightenReceipt("u1", path)).toBeNull();
    expect(storage.download).not.toHaveBeenCalled();
  });

  it("keeps the original when it cannot get lighter", async () => {
    optimizePdf.mockResolvedValue(null);
    expect(await lightenReceipt("u1", PATH)).toBeNull();
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it.each([
    ["the download", () => storage.download.mockResolvedValue({ data: null, error: new Error("network") })],
    ["the optimization", () => optimizePdf.mockRejectedValue(new Error("damaged"))],
    ["the upload", () => storage.upload.mockResolvedValue({ error: new Error("network") })],
  ])("keeps the original when %s fails", async (_name, fail) => {
    fail();
    expect(await lightenReceipt("u1", PATH)).toBeNull();
  });
});
