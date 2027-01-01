import { describe, expect, it } from "vitest";

import {
  MAX_IMAGE_DIMENSION,
  bogotaToday,
  isOwnReceiptPath,
  periodFromSegment,
  chargeDetailLabel,
  dueDateLabel,
  dueDay,
  fitWithin,
  historyRows,
  isOverdue,
  paymentBadge,
  receiptObjectName,
  receiptTypeError,
  shortDate,
} from "./athlete";
import { everyMonth } from "./due-days";

// 2031-01-06 12:00 in Bogotá (UTC-5).
const jan6 = new Date("2031-01-06T17:00:00Z");
// 2031-01-05 23:30 in Bogotá = 2031-01-06 04:30 UTC: still day 5 in Bogotá.
const jan5Late = new Date("2031-01-06T04:30:00Z");

describe("Vencido (L60): label only, pending past the due day of its month in Bogotá", () => {
  it("is overdue when pending after the due day of the charge month", () => {
    expect(isOverdue({ status: "pending", period: "2031-01-01" }, jan6, everyMonth(5))).toBe(true);
  });

  it("is not overdue on the due day itself (Bogotá time, not UTC)", () => {
    expect(isOverdue({ status: "pending", period: "2031-01-01" }, jan5Late, everyMonth(5))).toBe(false);
  });

  it("is overdue for a pending charge of an earlier month", () => {
    expect(isOverdue({ status: "pending", period: "2030-12-01" }, jan5Late, everyMonth(5))).toBe(true);
  });

  it("is due the last day of a month shorter than the due day", () => {
    expect(dueDay({ period: "2031-02-01" }, everyMonth(31))).toBe("2031-02-28");
    expect(dueDay({ period: "2031-02-01" }, everyMonth(5))).toBe("2031-02-05");
    expect(dueDay({ period: "2031-02-01", dueOn: "2031-03-02" }, everyMonth(5))).toBe("2031-03-02");
    expect(isOverdue({ status: "pending", period: "2031-02-01" }, new Date("2031-02-28T17:00:00Z"), everyMonth(31))).toBe(false);
    expect(isOverdue({ status: "pending", period: "2031-02-01" }, new Date("2031-03-01T17:00:00Z"), everyMonth(31))).toBe(true);
  });

  it("is never overdue once the receipt was sent or the payment confirmed", () => {
    expect(isOverdue({ status: "to_confirm", period: "2030-12-01" }, jan6, everyMonth(5))).toBe(false);
    expect(isOverdue({ status: "confirmed", period: "2030-12-01" }, jan6, everyMonth(5))).toBe(false);
  });

  it("follows the day of the month of the charge, not the one of another month", () => {
    const dueDays = [...everyMonth(5), { fromMonth: "2031-02-01", lastDay: 10 }];
    expect(isOverdue({ status: "pending", period: "2031-01-01" }, jan6, dueDays)).toBe(true);
    expect(dueDay({ period: "2031-01-01" }, dueDays)).toBe("2031-01-05");
    expect(dueDay({ period: "2031-02-01" }, dueDays)).toBe("2031-02-10");
  });

  it("follows the configured due day", () => {
    expect(isOverdue({ status: "pending", period: "2031-01-01" }, jan6, everyMonth(10))).toBe(false);
  });

  it("follows the own due date of a first-month charge, even past the end of its month (L64)", () => {
    const firstMonth = { status: "pending", period: "2031-01-01", classesIncluded: 5, dueOn: "2031-02-03" } as const;
    expect(isOverdue(firstMonth, jan6, everyMonth(5))).toBe(false);
    expect(isOverdue(firstMonth, new Date("2031-02-04T04:59:00Z"), everyMonth(5))).toBe(false);
    expect(isOverdue(firstMonth, new Date("2031-02-04T05:00:00Z"), everyMonth(5))).toBe(true);
    expect(isOverdue({ ...firstMonth, status: "to_confirm" }, new Date("2031-02-04T05:00:00Z"), everyMonth(5))).toBe(false);
  });

  it("labels the badge with Vencido or the status label", () => {
    expect(paymentBadge({ status: "pending", period: "2031-01-01" }, jan6, everyMonth(5))).toEqual({
      label: "Vencido",
      tone: "danger",
    });
    expect(paymentBadge({ status: "pending", period: "2031-01-01" }, jan6, everyMonth(10))).toEqual({
      label: "Pendiente",
      tone: "neutral",
    });
    expect(paymentBadge({ status: "to_confirm", period: "2031-01-01" }, jan6, everyMonth(5))).toEqual({
      label: "Por confirmar",
      tone: "award",
    });
    expect(paymentBadge({ status: "confirmed", period: "2031-01-01" }, jan6, everyMonth(5))).toEqual({
      label: "Confirmado",
      tone: "info",
    });
  });
});

describe("dates in Spanish", () => {
  it("writes the due date of a month", () => {
    expect(dueDateLabel("2031-01-05")).toBe("Vence el 5 de enero");
  });

  it("writes a short Bogotá date like the history rows", () => {
    expect(shortDate("2030-11-03T15:00:00Z")).toBe("03 de nov.");
    // 2030-11-04 03:00 UTC is still November 3 in Bogotá.
    expect(shortDate("2030-11-04T03:00:00Z")).toBe("03 de nov.");
  });
});

describe("history (Todos / Confirmados / Rechazados) from payment events", () => {
  const events = [
    { paymentId: "p1", period: "2030-09-01", action: "receipt_submitted", at: "2030-09-02T15:00:00Z", reason: null },
    { paymentId: "p1", period: "2030-09-01", action: "rejected", at: "2030-09-12T15:00:00Z", reason: "Borroso" },
    { paymentId: "p1", period: "2030-09-01", action: "confirmed", at: "2030-09-20T15:00:00Z", reason: null },
    { paymentId: "p2", period: "2030-11-01", action: "manual_confirmed", at: "2030-11-03T15:00:00Z", reason: "Efectivo" },
    { paymentId: "p3", period: "2030-12-01", action: "created", at: "2030-12-01T05:05:00Z", reason: null },
  ] as const;

  it("has one row per confirmation and per rejection, newest first", () => {
    expect(historyRows(events, "all")).toEqual([
      { id: "p2-2030-11-03T15:00:00Z", paymentId: "p2", period: "2030-11-01", kind: "confirmed", at: "2030-11-03T15:00:00Z", reason: null },
      { id: "p1-2030-09-20T15:00:00Z", paymentId: "p1", period: "2030-09-01", kind: "confirmed", at: "2030-09-20T15:00:00Z", reason: null },
      { id: "p1-2030-09-12T15:00:00Z", paymentId: "p1", period: "2030-09-01", kind: "rejected", at: "2030-09-12T15:00:00Z", reason: "Borroso" },
    ]);
  });

  it("filters confirmed and rejected rows", () => {
    expect(historyRows(events, "confirmed").map((row) => row.paymentId)).toEqual(["p2", "p1"]);
    expect(historyRows(events, "rejected").map((row) => row.kind)).toEqual(["rejected"]);
  });

  it("does not show the admin's manual note as a reason", () => {
    expect(historyRows(events, "confirmed")[0].reason).toBeNull();
  });
});

describe("receipt files (ADR-0014)", () => {
  it("accepts JPG, PNG, WebP and PDF only", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp", "application/pdf"]) {
      expect(receiptTypeError(type)).toBeNull();
    }
    expect(receiptTypeError("image/gif")).toBe("El comprobante debe ser una imagen JPG o PNG, o un PDF.");
    expect(receiptTypeError("")).toBe("El comprobante debe ser una imagen JPG o PNG, o un PDF.");
  });

  it("resizes images to fit the maximum dimension, keeping the aspect ratio", () => {
    expect(MAX_IMAGE_DIMENSION).toBe(2000);
    expect(fitWithin(4000, 3000, 2000)).toEqual({ width: 2000, height: 1500 });
    expect(fitWithin(1000, 4000, 2000)).toEqual({ width: 500, height: 2000 });
    expect(fitWithin(800, 600, 2000)).toEqual({ width: 800, height: 600 });
  });

  it("names the object inside her own folder with a unique suffix", () => {
    expect(receiptObjectName("u1", "2031-01-01", "application/pdf", "abc")).toBe("u1/2031-01-abc.pdf");
    expect(receiptObjectName("u1", "2031-01-01", "image/webp", "xyz")).toBe("u1/2031-01-xyz.webp");
  });
});

describe("URL months and Bogotá today", () => {
  it("reads a YYYY-MM segment as its month", () => {
    expect(periodFromSegment("2031-03")).toBe("2031-03-01");
    expect(periodFromSegment("2031-13")).toBeNull();
    expect(periodFromSegment("historial")).toBeNull();
  });

  it("gives the Bogotá date, not the UTC one", () => {
    expect(bogotaToday(jan5Late)).toBe("2031-01-05");
  });
});

describe("discarding an unlinked receipt (only her own folder)", () => {
  it("accepts an object directly inside her folder", () => {
    expect(isOwnReceiptPath("u1", "u1/2031-01-abc.pdf")).toBe(true);
  });

  it("rejects another folder, nested or traversal paths and empty names", () => {
    expect(isOwnReceiptPath("u1", "u2/2031-01-abc.pdf")).toBe(false);
    expect(isOwnReceiptPath("u1", "u1/../u2/x.pdf")).toBe(false);
    expect(isOwnReceiptPath("u1", "u1/sub/x.pdf")).toBe(false);
    expect(isOwnReceiptPath("u1", "u1/")).toBe(false);
    expect(isOwnReceiptPath("u1", "u1x/a.pdf")).toBe(false);
  });
});

describe("line under a charge", () => {
  it("is the due day, with the classes included in a first-month charge", () => {
    expect(chargeDetailLabel({ period: "2031-01-01", classesIncluded: null }, everyMonth(5))).toBe("Vence el 5 de enero");
    expect(chargeDetailLabel({ period: "2031-01-01", classesIncluded: 5, dueOn: "2031-01-21" }, everyMonth(5))).toBe(
      "5 clases de enero · Vence el 21 de enero",
    );
    expect(chargeDetailLabel({ period: "2031-01-01", classesIncluded: 1, dueOn: "2031-02-03" }, everyMonth(5))).toBe(
      "1 clase de enero · Vence el 3 de febrero",
    );
  });
});
