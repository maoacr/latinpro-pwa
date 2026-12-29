import { describe, expect, it } from "vitest";

import { PAYMENT_STATUS_LABELS, transition } from "./status";

describe("payment status machine (Pendiente → Por confirmar → Confirmado)", () => {
  it("labels the statuses in Spanish", () => {
    expect(PAYMENT_STATUS_LABELS).toEqual({
      pending: "Pendiente",
      to_confirm: "Por confirmar",
      confirmed: "Confirmado",
    });
  });

  it("lets the athlete submit a receipt only while pending", () => {
    expect(transition("pending", "submit_receipt", { actor: "athlete" })).toEqual({
      ok: true,
      to: "to_confirm",
      manual: false,
    });
    expect(transition("to_confirm", "submit_receipt", { actor: "athlete" })).toEqual({
      ok: false,
      error: "invalid_status",
    });
    expect(transition("pending", "submit_receipt", { actor: "admin" })).toEqual({
      ok: false,
      error: "forbidden",
    });
  });

  it("lets the admin confirm only a payment to confirm", () => {
    expect(transition("to_confirm", "confirm", { actor: "admin" })).toEqual({
      ok: true,
      to: "confirmed",
      manual: false,
    });
    expect(transition("pending", "confirm", { actor: "admin" })).toEqual({
      ok: false,
      error: "invalid_status",
    });
    expect(transition("to_confirm", "confirm", { actor: "athlete" })).toEqual({
      ok: false,
      error: "forbidden",
    });
  });

  it("requires a reason to reject, and rejection returns to pending", () => {
    expect(transition("to_confirm", "reject", { actor: "admin", text: "  " })).toEqual({
      ok: false,
      error: "reason_required",
    });
    expect(transition("to_confirm", "reject", { actor: "admin", text: "Ilegible" })).toEqual({
      ok: true,
      to: "pending",
      manual: false,
    });
    expect(transition("confirmed", "reject", { actor: "admin", text: "Ilegible" })).toEqual({
      ok: false,
      error: "invalid_status",
    });
  });

  it("requires a note for a manual payment, which confirms a pending or to-confirm payment as manual", () => {
    expect(transition("pending", "confirm_manual", { actor: "admin" })).toEqual({
      ok: false,
      error: "note_required",
    });
    expect(transition("pending", "confirm_manual", { actor: "admin", text: "Efectivo" })).toEqual({
      ok: true,
      to: "confirmed",
      manual: true,
    });
    expect(transition("to_confirm", "confirm_manual", { actor: "admin", text: "Extracto" })).toEqual({
      ok: true,
      to: "confirmed",
      manual: true,
    });
    expect(transition("to_confirm", "confirm_manual", { actor: "admin", text: " " })).toEqual({
      ok: false,
      error: "note_required",
    });
    expect(transition("confirmed", "confirm_manual", { actor: "admin", text: "Efectivo" })).toEqual({
      ok: false,
      error: "invalid_status",
    });
    expect(transition("pending", "confirm_manual", { actor: "athlete", text: "Efectivo" })).toEqual({
      ok: false,
      error: "forbidden",
    });
  });

  it("never lets a coach change a payment, and a confirmed payment is final", () => {
    expect(transition("to_confirm", "confirm", { actor: "coach" })).toEqual({
      ok: false,
      error: "forbidden",
    });
    expect(transition("confirmed", "confirm", { actor: "admin" })).toEqual({
      ok: false,
      error: "invalid_status",
    });
  });
});
