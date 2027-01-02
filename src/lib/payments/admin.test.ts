import { describe, expect, it } from "vitest";

import {
  MANUAL_NOTE_REQUIRED,
  QUICK_REASONS,
  REJECT_REASON_REQUIRED,
  adminPaymentsHref,
  composeRejectReason,
  manualPaymentTarget,
  profilePaymentDetail,
  manualNoteError,
  parseAdminFilters,
  rejectReasonError,
  rowDetail,
} from "./admin";
import { everyMonth } from "./due-days";

describe("admin Pagos filters (L61: tabs, month and overdue)", () => {
  it("defaults to the to-confirm tab without month or overdue filter", () => {
    expect(parseAdminFilters({})).toEqual({ tab: "to_confirm", month: null, overdue: false, shown: 50 });
  });

  it("reads the tab, a valid month and the overdue filter", () => {
    expect(parseAdminFilters({ tab: "confirmados", mes: "2031-01", vencidos: "1" })).toEqual({
      tab: "confirmed",
      month: "2031-01-01",
      overdue: true,
      shown: 50,
    });
    expect(parseAdminFilters({ tab: "rechazados" }).tab).toBe("rejected");
  });

  it("ignores an unknown tab, an invalid month and repeated params", () => {
    expect(parseAdminFilters({ tab: "otro", mes: "2031-13" })).toEqual({
      tab: "to_confirm",
      month: null,
      overdue: false,
      shown: 50,
    });
    expect(parseAdminFilters({ tab: ["rechazados", "confirmados"], mes: ["2031-02"] })).toMatchObject({
      tab: "rejected",
      month: "2031-02-01",
    });
  });

  it("builds the URL of a filter change, keeping the other filters", () => {
    const filters = { tab: "confirmed", month: "2031-01-01", overdue: false, shown: 100 } as const;
    expect(adminPaymentsHref(filters, { tab: "rejected" })).toBe("/admin/pagos?tab=rechazados&mes=2031-01");
    expect(adminPaymentsHref(filters, { month: null })).toBe("/admin/pagos?tab=confirmados");
    expect(adminPaymentsHref(filters, { shown: 150 })).toBe("/admin/pagos?tab=confirmados&mes=2031-01&ver=150");
    expect(adminPaymentsHref({ tab: "to_confirm", month: null, overdue: false, shown: 50 }, {})).toBe("/admin/pagos");
    expect(adminPaymentsHref({ tab: "to_confirm", month: null, overdue: false, shown: 50 }, { overdue: true })).toBe(
      "/admin/pagos?vencidos=1",
    );
  });
});

describe("row detail of the inbox", () => {
  const jan = "2031-01-01";
  it("writes the designed to-confirm line", () => {
    expect(rowDetail({ kind: "to_confirm", period: jan, at: null })).toBe("Pago de enero · comprobante recibido");
  });

  it("writes when it was confirmed, rejected or that it is overdue", () => {
    expect(rowDetail({ kind: "confirmed", period: jan, at: "2031-01-03T15:00:00Z" })).toBe(
      "Pago de enero · confirmado el 03 de ene.",
    );
    expect(rowDetail({ kind: "rejected", period: jan, at: "2031-01-04T15:00:00Z" })).toBe(
      "Pago de enero · rechazado el 04 de ene.",
    );
    expect(rowDetail({ kind: "overdue", period: jan, at: null })).toBe("Pago de enero · vencido");
  });
});

describe("rejection reason and manual payment note", () => {
  it("offers the designed quick reasons", () => {
    expect(QUICK_REASONS).toEqual(["Monto incorrecto", "Ilegible", "No llegó", "Otro"]);
  });

  it("requires a written reason even with a quick reason chosen", () => {
    expect(rejectReasonError("   ")).toBe(REJECT_REASON_REQUIRED);
    expect(REJECT_REASON_REQUIRED).toBe("Escribe un motivo para rechazar el pago.");
    expect(rejectReasonError("No se ve la referencia")).toBeNull();
  });

  it("prefixes the quick reason, except Otro", () => {
    expect(composeRejectReason("Ilegible", "  no se ve el monto ")).toBe("Ilegible: no se ve el monto");
    expect(composeRejectReason("Otro", "la cuenta no coincide")).toBe("la cuenta no coincide");
    expect(composeRejectReason(null, "texto")).toBe("texto");
  });

  it("requires the manual payment note", () => {
    expect(manualNoteError("")).toBe(MANUAL_NOTE_REQUIRED);
    expect(manualNoteError("Pagó en efectivo")).toBeNull();
  });
});

describe("athlete profile Pagos tab (P4b)", () => {
  it("writes the designed line of each status (Confirmado instead of Pagado)", () => {
    expect(
      profilePaymentDetail({ status: "confirmed", period: "2030-12-01", confirmedAt: "2030-12-03T15:00:00Z" }, everyMonth(5)),
    ).toBe("Confirmado el 3 de diciembre");
    expect(profilePaymentDetail({ status: "to_confirm", period: "2031-01-01", confirmedAt: null }, everyMonth(5))).toBe(
      "Comprobante recibido · por confirmar",
    );
    expect(profilePaymentDetail({ status: "pending", period: "2031-02-01", confirmedAt: null }, everyMonth(5))).toBe(
      "Vence el 5 de febrero",
    );
    expect(
      profilePaymentDetail(
        { status: "pending", period: "2031-02-01", confirmedAt: null, classesIncluded: 5, dueOn: "2031-02-21" },
        everyMonth(5),
      ),
    ).toBe("5 clases de febrero · Vence el 21 de febrero");
  });

  it("registers the manual payment on the oldest open month", () => {
    const payments = [
      { id: "c", status: "confirmed", period: "2030-12-01" },
      { id: "t", status: "to_confirm", period: "2031-01-01" },
      { id: "p", status: "pending", period: "2031-02-01" },
    ] as const;
    expect(manualPaymentTarget(payments)?.id).toBe("t");
    expect(manualPaymentTarget([payments[0]])).toBeNull();
  });
});
