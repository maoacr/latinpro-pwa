// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { createAdminClient } from "@/lib/supabase/admin";

import { deleteExpiredReceipts } from "./receipt-retention";

const A = "u1/2030-01-a.webp";
const B = "u2/2030-01-b.pdf";

const order: string[] = [];
const from = vi.fn();
const remove = vi.fn();
const rpc = vi.fn();
const admin = { rpc, storage: { from } } as unknown as ReturnType<typeof createAdminClient>;

/** What the database and Storage answer: the expired files, then how many it marked. */
function arrange({ expired = [A, B], listError = null as unknown, removeError = null as unknown, settleError = null as unknown } = {}) {
  rpc.mockImplementation(async (name: string, args?: { p_paths: string[] }) => {
    order.push(name);
    if (name === "expired_receipts") return { data: listError ? null : expired.map((path) => ({ path })), error: listError };
    return { data: settleError ? null : args?.p_paths.length, error: settleError };
  });
  remove.mockImplementation(async () => {
    order.push("remove");
    return { error: removeError };
  });
}

beforeEach(() => {
  order.length = 0;
  vi.clearAllMocks();
  from.mockReturnValue({ remove });
  arrange();
});

describe("deleteExpiredReceipts (ADR-0014)", () => {
  it("deletes what the database says that expired, and only then records it", async () => {
    expect(await deleteExpiredReceipts(admin)).toEqual({ receipts: 2 });
    expect(order).toEqual(["expired_receipts", "remove", "settle_deleted_receipts"]);
    expect(from).toHaveBeenCalledExactlyOnceWith("receipts");
    expect(remove).toHaveBeenCalledExactlyOnceWith([A, B]);
    expect(rpc).toHaveBeenLastCalledWith("settle_deleted_receipts", { p_paths: [A, B] });
  });

  it("touches nothing when nothing expired, as in a second run", async () => {
    arrange({ expired: [] });
    expect(await deleteExpiredReceipts(admin)).toEqual({ receipts: 0 });
    expect(order).toEqual(["expired_receipts"]);
  });

  it("deletes nothing when the list cannot be read", async () => {
    arrange({ listError: { code: "57014" } });
    await expect(deleteExpiredReceipts(admin)).rejects.toThrow("expired_receipts: 57014");
    expect(remove).not.toHaveBeenCalled();
  });

  it("records nothing when Storage fails, so the next run tries again", async () => {
    arrange({ removeError: { name: "StorageApiError", message: A } });
    await expect(deleteExpiredReceipts(admin)).rejects.toThrow(/^remove from receipts: StorageApiError$/);
    expect(order).toEqual(["expired_receipts", "remove"]);
  });

  it("says when the deletion could not be recorded", async () => {
    arrange({ settleError: { code: "55P03" } });
    await expect(deleteExpiredReceipts(admin)).rejects.toThrow("settle_deleted_receipts: 55P03");
  });
});
