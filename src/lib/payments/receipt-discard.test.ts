import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const counts: Record<string, number> = {};
const remove = vi.fn(async () => ({ error: null }));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => ({
      select: () => ({
        eq: async () => ({ count: counts[table] ?? 0, error: null }),
      }),
    }),
    storage: { from: () => ({ remove }) },
  }),
}));

const { discardUnlinkedReceipt } = await import("./receipt-discard");

describe("discardUnlinkedReceipt (only files no payment or payment event ever referenced)", () => {
  beforeEach(() => {
    remove.mockClear();
    counts.payments = 0;
    counts.payment_events = 0;
  });

  it("removes her uploaded file that nothing references", async () => {
    await discardUnlinkedReceipt("u1", "u1/2031-01-abc.pdf");
    expect(remove).toHaveBeenCalledWith(["u1/2031-01-abc.pdf"]);
  });

  it("keeps a file a payment references (a lost response after a successful submission)", async () => {
    counts.payments = 1;
    await discardUnlinkedReceipt("u1", "u1/2031-01-abc.pdf");
    expect(remove).not.toHaveBeenCalled();
  });

  it("keeps a rejected receipt kept as evidence in the payment events", async () => {
    counts.payment_events = 2;
    await discardUnlinkedReceipt("u1", "u1/2031-01-old.pdf");
    expect(remove).not.toHaveBeenCalled();
  });

  it("never touches another folder", async () => {
    await discardUnlinkedReceipt("u1", "u2/2031-01-abc.pdf");
    expect(remove).not.toHaveBeenCalled();
  });
});
