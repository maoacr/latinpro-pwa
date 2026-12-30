import { describe, expect, it } from "vitest";

import type { Group } from "@/lib/groups/groups";
import type { Weekday } from "@/lib/groups/week";
import type { PaymentStatus } from "@/lib/payments/status";

import { homePayments, nextClass, nextClassLabel, paymentLine, usageView } from "./athlete";

// Wednesday, December 30, 2026 in Bogotá (UTC-5).
const at = (time: string, day = "2026-12-30") => new Date(`${day}T${time}:00-05:00`);

const group = (name: string, days: Weekday[], startsAt = "16:00", endsAt = "18:00"): Group => ({
  id: name,
  name,
  disciplineId: "d",
  discipline: "Gimnasia artística",
  hasLevels: true,
  modality: "competitive",
  level: 2,
  coachId: "c",
  coachName: "Laura Pérez",
  slots: days.map((weekday) => ({ weekday, startsAt, endsAt })),
});

describe("nextClass", () => {
  const groups = [group("Nivel 2", [1, 3, 5])];

  it("is the class of today until it ends", () => {
    expect(nextClass(groups, at("08:00"))).toEqual({
      date: "2026-12-30",
      startsAt: "16:00",
      groupName: "Nivel 2",
      discipline: "Gimnasia artística",
    });
    expect(nextClass(groups, at("17:59"))?.date).toBe("2026-12-30");
    expect(nextClass(groups, at("18:00"))?.date).toBe("2027-01-01");
  });

  it("uses the day of Bogotá, not UTC", () => {
    // 8 PM on Tuesday in Bogotá is already Wednesday in UTC.
    expect(nextClass(groups, at("20:00", "2026-12-29"))).toMatchObject({ date: "2026-12-30" });
    expect(nextClassLabel({ date: "2026-12-30", startsAt: "16:00" }, at("20:00", "2026-12-29"))).toBe("Mañana · 16:00");
  });

  it("finds the same day of next week when the only class already ended", () => {
    expect(nextClass([group("Nivel 2", [3])], at("19:00"))?.date).toBe("2027-01-06");
  });

  it("takes the earliest across her groups", () => {
    const both = [group("Nivel 2", [3], "17:30", "19:30"), group("Porras", [3], "15:30", "17:30")];
    expect(nextClass(both, at("08:00"))?.groupName).toBe("Porras");
    expect(nextClass(both, at("17:30"))?.groupName).toBe("Nivel 2");
  });

  it("is null without groups or without a schedule", () => {
    expect(nextClass([], at("08:00"))).toBeNull();
    expect(nextClass([group("Nivel 2", [])], at("08:00"))).toBeNull();
  });
});

describe("nextClassLabel", () => {
  it.each([
    ["2026-12-30", "Hoy · 16:00"],
    ["2026-12-31", "Mañana · 16:00"],
    ["2027-01-04", "Lunes 4 de enero · 16:00"],
  ])("%s", (date, label) => {
    expect(nextClassLabel({ date, startsAt: "16:00" }, at("08:00"))).toBe(label);
  });
});

const payment = (period: string, status: PaymentStatus, dueOn: string | null = null) => ({ period, status, dueOn });

describe("homePayments", () => {
  it("shows every open payment, oldest first", () => {
    const payments = [
      payment("2027-01-01", "pending"),
      payment("2026-11-01", "confirmed"),
      payment("2026-12-01", "to_confirm"),
    ];
    expect(homePayments(payments, "2027-01-01").map(({ period }) => period)).toEqual(["2026-12-01", "2027-01-01"]);
  });

  it("shows the confirmed one of this month when nothing is open", () => {
    const payments = [payment("2026-12-01", "confirmed"), payment("2027-01-01", "confirmed")];
    expect(homePayments(payments, "2027-01-01").map(({ period }) => period)).toEqual(["2027-01-01"]);
    expect(homePayments(payments, "2027-02-01")).toEqual([]);
  });
});

describe("paymentLine", () => {
  const january = payment("2027-01-01", "pending");

  it.each([
    ["2027-01-01", "Vence el 5 de enero. Te quedan 4 días."],
    ["2027-01-04", "Vence mañana."],
    ["2027-01-05", "Vence hoy."],
    ["2027-01-06", "Venció el 5 de enero."],
    ["2027-02-01", "Venció el 5 de enero."],
  ])("pending on %s", (day, line) => {
    expect(paymentLine(january, at("22:00", day), 5)).toBe(line);
  });

  it("uses the due day of a first-month charge", () => {
    const charge = payment("2026-12-01", "pending", "2027-01-03");
    expect(paymentLine(charge, at("08:00"), 5)).toBe("Vence el 3 de enero. Te quedan 4 días.");
    expect(paymentLine(charge, at("08:00", "2027-01-04"), 5)).toBe("Venció el 3 de enero.");
  });

  it("stops at the end of a month shorter than the due day", () => {
    expect(paymentLine(payment("2027-02-01", "pending"), at("08:00", "2027-02-26"), 31)).toBe(
      "Vence el 28 de febrero. Te quedan 2 días.",
    );
  });

  it("says who has to act once the receipt was sent", () => {
    expect(paymentLine(payment("2027-01-01", "to_confirm"), at("08:00"), 5)).toBe("Tu comprobante está en revisión.");
    expect(paymentLine(payment("2027-01-01", "confirmed"), at("08:00"), 5)).toBe("La academia confirmó tu pago.");
  });
});

describe("usageView", () => {
  const usage = (paidClasses: number | null, takenClasses: number, missedClasses = 0) => ({ paidClasses, takenClasses, missedClasses });

  it.each([
    [usage(8, 5), { label: "5 de 8 clases tomadas este mes", share: 63, left: "Te quedan 3 clases.", missed: null }],
    [usage(8, 7), { label: "7 de 8 clases tomadas este mes", share: 88, left: "Te queda 1 clase.", missed: null }],
    [usage(1, 0), { label: "0 de 1 clase tomada este mes", share: 0, left: "Te queda 1 clase.", missed: null }],
    [
      usage(8, 9),
      { label: "9 de 8 clases tomadas este mes", share: 100, left: "Ya tomaste todas tus clases de este mes.", missed: null },
    ],
    [usage(null, 1), { label: "1 clase tomada este mes", share: null, left: null, missed: null }],
    [usage(null, 0), null],
  ])("%o", (counts, view) => {
    expect(usageView(counts)).toEqual(view);
  });

  it.each([
    [usage(8, 5, 1), "5 de 8 clases tomadas este mes", "Te quedan 2 clases.", "Faltaste a 1 clase, que también se descuenta."],
    [usage(8, 5, 2), "5 de 8 clases tomadas este mes", "Te queda 1 clase.", "Faltaste a 2 clases, que también se descuentan."],
    [usage(8, 7, 1), "7 de 8 clases tomadas este mes", "No te quedan clases este mes.", "Faltaste a 1 clase, que también se descuenta."],
    [usage(8, 7, 3), "7 de 8 clases tomadas este mes", "No te quedan clases este mes.", "Faltaste a 3 clases, que también se descuentan."],
    [usage(null, 0, 1), "0 clases tomadas este mes", null, "Faltaste a 1 clase."],
  ])("subtracts the missed classes too (L70): %o", (counts, label, left, missed) => {
    expect(usageView(counts)).toMatchObject({ label, left, missed });
  });
});
