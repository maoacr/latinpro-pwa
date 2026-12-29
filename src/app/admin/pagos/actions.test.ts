import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const rpc = vi.fn();
const isAdmin = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc }) }));
vi.mock("@/lib/athletes/create-athlete", () => ({ callerIsActiveAdmin: (...args: unknown[]) => isAdmin(...args) }));

const {
  adjustChargeAction,
  confirmManualPaymentAction,
  confirmPaymentAction,
  createFirstMonthChargeAction,
  rejectPaymentAction,
} = await import("./actions");

const ID = "6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f60";

describe("admin payment actions (P4a; ADR-0012, ADR-0037)", () => {
  beforeEach(() => {
    rpc.mockReset().mockResolvedValue({ error: null });
    isAdmin.mockReset().mockResolvedValue("admin-id");
  });

  it("refuses a caller that is not an active admin without calling the database", async () => {
    isAdmin.mockResolvedValue(null);
    expect(await confirmPaymentAction(ID)).toEqual({ status: "forbidden" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("answers not_found for an id that is not a uuid", async () => {
    expect(await confirmPaymentAction("x")).toEqual({ status: "not_found" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("confirms through confirm_payment", async () => {
    expect(await confirmPaymentAction(ID)).toEqual({ status: "saved" });
    expect(rpc).toHaveBeenCalledWith("confirm_payment", { p_payment_id: ID });
  });

  it("rejects with the composed reason and drops an unknown quick reason", async () => {
    await rejectPaymentAction(ID, { quick: "Ilegible", text: " no se ve el monto " });
    expect(rpc).toHaveBeenCalledWith("reject_payment", { p_payment_id: ID, p_reason: "Ilegible: no se ve el monto" });
    await rejectPaymentAction(ID, { quick: "Inventado", text: "texto" });
    expect(rpc).toHaveBeenLastCalledWith("reject_payment", { p_payment_id: ID, p_reason: "texto" });
  });

  it("refuses a blank or too long reason or note as invalid input, without calling the database", async () => {
    expect(await rejectPaymentAction(ID, { quick: null, text: "  " })).toEqual({ status: "invalid_input" });
    expect(await rejectPaymentAction(ID, { quick: "Monto incorrecto", text: "x".repeat(490) })).toEqual({
      status: "invalid_input",
    });
    expect(await confirmManualPaymentAction(ID, "")).toEqual({ status: "invalid_input" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("maps the SQL error codes", async () => {
    for (const [code, status] of [
      ["23514", "invalid"],
      ["42501", "forbidden"],
      ["P0002", "not_found"],
      ["XX000", "error"],
    ] as const) {
      rpc.mockResolvedValueOnce({ error: { code } });
      expect(await confirmManualPaymentAction(ID, "Efectivo")).toEqual({ status });
    }
  });

  it("adjusts a first-month charge through adjust_first_month_charge", async () => {
    const values = { classes: "4", amount: "90000", reason: " Festivo " };
    expect(await adjustChargeAction(ID, values)).toEqual({ status: "saved" });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("adjust_first_month_charge", {
      p_charge_id: ID,
      p_classes: 4,
      p_amount_cop: 90000,
      p_reason: "Festivo",
    });
    expect(await adjustChargeAction(ID, { ...values, reason: "" })).toEqual({ status: "invalid_input" });
    isAdmin.mockResolvedValue(null);
    expect(await adjustChargeAction(ID, values)).toEqual({ status: "forbidden" });
    expect(rpc).toHaveBeenCalledOnce();
  });

  it("creates a first-month charge for the current Bogotá month, once", async () => {
    vi.useFakeTimers({ now: new Date("2031-02-01T04:30:00Z") });
    const values = { classes: "3", amount: "67500", reason: "Entró sin grupo" };
    expect(await createFirstMonthChargeAction(ID, values)).toEqual({ status: "saved" });
    vi.useRealTimers();
    expect(rpc).toHaveBeenCalledExactlyOnceWith("create_manual_first_month_charge", {
      p_athlete_id: ID,
      p_period: "2031-01-01",
      p_classes_included: 3,
      p_amount_cop: 67500,
      p_note: "Entró sin grupo",
    });
    rpc.mockResolvedValueOnce({ error: { code: "23505" } });
    expect(await createFirstMonthChargeAction(ID, values)).toEqual({ status: "invalid" });
  });
});
