import { beforeEach, describe, expect, it, vi } from "vitest";

const { athleteSession, loadAthletePayment, submitReceipt, lightenReceipt, discard, connectJobs } = vi.hoisted(() => ({
  athleteSession: vi.fn(),
  loadAthletePayment: vi.fn(),
  submitReceipt: vi.fn(),
  lightenReceipt: vi.fn(),
  discard: vi.fn(),
  connectJobs: vi.fn(),
}));
vi.mock("@/lib/plans/session", () => ({ athleteSession }));
vi.mock("@/lib/payments/athlete-data", () => ({ loadAthletePayment, submitReceipt }));
vi.mock("@/lib/payments/receipt-lighten", () => ({ lightenReceipt }));
vi.mock("@/lib/payments/receipt-discard", () => ({ discardUnlinkedReceipt: discard }));

vi.mock("@/lib/jobs/connect", () => ({ connectJobs }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => "admin" }));

import { submitReceiptAction } from "./actions";

const ORIGINAL = "u1/2031-01-abc.pdf";
const LIGHTER = "u1/lighter.pdf";
const submit = (path = ORIGINAL) => submitReceiptAction({ period: "2031-01-01", path, paidOn: null, reference: "" });

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  athleteSession.mockReset().mockResolvedValue({ userId: "u1", supabase: "hers" });
  loadAthletePayment.mockReset().mockResolvedValue({ id: "p1" });
  submitReceipt.mockReset().mockResolvedValue({ status: "submitted" });
  lightenReceipt.mockReset().mockResolvedValue(LIGHTER);
  discard.mockReset().mockResolvedValue(undefined);
  connectJobs.mockReset().mockResolvedValue(undefined);
});

const submittedPath = () => submitReceipt.mock.calls[0][1].path;
const discarded = () => discard.mock.calls.map(([, path]) => path);

describe("submitReceiptAction (ADR-0014)", () => {
  it("submits the lighter copy and removes the original", async () => {
    expect(await submit()).toEqual({ status: "submitted" });
    expect(submittedPath()).toBe(LIGHTER);
    expect(discarded()).toEqual([ORIGINAL]);
  });

  it("submits the original when it cannot get lighter, and removes nothing", async () => {
    lightenReceipt.mockResolvedValue(null);
    await submit();
    expect(submittedPath()).toBe(ORIGINAL);
    expect(discarded()).toEqual([]);
  });

  it.each([
    ["is refused", () => submitReceipt.mockResolvedValue({ status: "invalid" })],
    ["breaks", () => submitReceipt.mockRejectedValue(new Error("network"))],
  ])("removes both when the submission %s", async (_name, fail) => {
    fail();
    expect((await submit()).status).not.toBe("submitted");
    expect(discarded()).toEqual([ORIGINAL, LIGHTER]);
  });

  it("connects the job that will delete it one day, without depending on it", async () => {
    connectJobs.mockRejectedValue(new Error("connect_notice_sender: 57014"));
    expect(await submit()).toEqual({ status: "submitted" });
    expect(connectJobs).toHaveBeenCalledExactlyOnceWith("admin");
    expect(discarded()).toEqual([ORIGINAL]);
  });

  it("does not connect it for a receipt that was not submitted", async () => {
    submitReceipt.mockResolvedValue({ status: "invalid" });
    await submit();
    expect(connectJobs).not.toHaveBeenCalled();
  });

  it("touches nothing without her session", async () => {
    athleteSession.mockResolvedValue(null);
    expect(await submit()).toEqual({ status: "error" });
    expect(lightenReceipt).not.toHaveBeenCalled();
    expect(discarded()).toEqual([]);
  });
});
