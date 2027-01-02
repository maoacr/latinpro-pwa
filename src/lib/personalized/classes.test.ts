import { describe, expect, it } from "vitest";

import {
  type PersonalizedClass,
  academyCancellations,
  adminClassState,
  coachCancellations,
  bookingMessage,
  cancelText,
  classState,
  creditsLabel,
  endOf,
  movedLabel,
  needsCoach,
  personalizedLine,
  splitClasses,
  whenLabel,
  withCoach,
} from "./classes";

// Wednesday, December 30, 2026.
const TODAY = "2026-12-30";

const item = (over: Partial<PersonalizedClass> = {}): PersonalizedClass => ({
  id: "1",
  athleteId: "a",
  athleteName: "Sofía Ramírez",
  coachId: "c",
  coachName: "Laura Pérez",
  date: "2027-01-02",
  startsAt: "09:00",
  endsAt: "10:00",
  status: "scheduled",
  attendance: null,
  movedFrom: null,
  cancelReason: null,
  cancelledByAthlete: false,
  canChange: true,
  noticeHours: 24,
  ...over,
});

describe("words of a personalized class", () => {
  it("says when it is", () => {
    expect(whenLabel(item(), TODAY)).toBe("Sábado 2 de enero · 09:00 a 10:00");
    expect(whenLabel(item({ date: TODAY }), TODAY)).toBe("Hoy · 09:00 a 10:00");
    expect(whenLabel(item({ date: "2026-12-31" }), TODAY)).toBe("Mañana · 09:00 a 10:00");
    expect(movedLabel("2027-01-01 15:00")).toBe("Antes: viernes 1 de enero · 15:00");
    expect(movedLabel(null)).toBeNull();
  });

  it.each([
    [{}, "Agendada"],
    [{ date: TODAY }, "Agendada"],
    [{ date: "2026-12-29" }, "Sin marcar"],
    [{ attendance: "present" as const }, "Tomada"],
    [{ attendance: "absent" as const }, "No asistió"],
    [{ status: "cancelled" as const }, "Cancelada"],
  ])("%o is %s", (over, label) => expect(classState(item(over), TODAY).label).toBe(label));

  it("waits for a coach until the academy assigns her (L109)", () => {
    const waiting = item({ coachId: null, coachName: null });
    expect(withCoach(item())).toBe("Con Laura Pérez");
    expect(withCoach(waiting)).toBe("Entrenador por asignar");
    expect(personalizedLine(waiting)).toBe("Clase personalizada · entrenador por asignar");
    // Also once it passed: somebody gave it, and nobody said who.
    expect(adminClassState({ ...waiting, date: "2026-12-29" }, TODAY)).toEqual({ label: "Sin entrenador", tone: "award" });
    expect(adminClassState(item(), TODAY).label).toBe("Agendada");
    expect([waiting, item(), { ...waiting, status: "cancelled" as const }, { ...waiting, attendance: "present" as const }].map(needsCoach)).toEqual([
      true,
      false,
      false,
      false,
    ]);
  });

  it("says who cancelled it and why", () => {
    expect(cancelText(item({ cancelledByAthlete: true }))).toBe("La canceló la deportista.");
    expect(cancelText(item({ cancelReason: "Festivo" }))).toBe("Motivo: Festivo");
    expect(cancelText(item())).toBe("La canceló la academia.");
  });

  it("says how many she can book in each month", () => {
    const credits = (first: number, second: number, bookable = first + second) => ({
      months: [
        { month: "2027-01-01", available: first },
        { month: "2027-02-01", available: second },
      ],
      bookable,
    });
    expect(creditsLabel(credits(1, 0))).toBe("1 clase para enero");
    expect(creditsLabel(credits(3, 1))).toBe("3 clases para enero y 1 para febrero");
    expect(creditsLabel(credits(0, 2))).toBe("2 clases para febrero");
    expect(creditsLabel(credits(0, 0))).toBeNull();
    // Returned by the academy: one class, for either month.
    expect(creditsLabel(credits(1, 1, 1))).toBe("1 clase entre enero y febrero");
  });

  it("explains every refusal, naming the notice", () => {
    expect(bookingMessage("too_late", 24)).toContain("mínimo 24 horas antes");
    expect(bookingMessage("too_late", 1)).toContain("mínimo 1 hora antes");
    expect(bookingMessage("unavailable", 24)).toBe("Esa hora ya no está libre. Elige otra.");
  });
});

describe("lists", () => {
  const today = item({ id: "today", date: TODAY });
  const next = item({ id: "next" });
  const past = item({ id: "past", date: "2026-12-29" });
  const cancelled = item({ id: "cancelled", date: "2027-01-03", status: "cancelled" });

  it("puts the coming ones first to last and the others last to first", () => {
    const { upcoming, past: others } = splitClasses([past, next, cancelled, today], TODAY);
    expect(upcoming.map(({ id }) => id)).toEqual(["today", "next"]);
    expect(others.map(({ id }) => id)).toEqual(["cancelled", "past"]);
  });

  it("warns about the ones the academy cancelled, not about hers", () => {
    const hers = item({ status: "cancelled", cancelledByAthlete: true });
    const old = item({ status: "cancelled", date: "2026-12-29" });
    expect(academyCancellations([cancelled, hers, old, next], TODAY)).toEqual([cancelled]);
    // Her coach cancelled none of them.
    expect(coachCancellations([cancelled, hers, old, next], TODAY)).toEqual([cancelled, hers]);
  });
});

describe("hours", () => {
  it("ends an hour later", () => {
    expect(endOf("09:00", 60)).toBe("10:00");
    expect(endOf("09:30", 45)).toBe("10:15");
  });
});
