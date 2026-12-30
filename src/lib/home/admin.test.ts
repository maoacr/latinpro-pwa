import { describe, expect, it } from "vitest";

import { MATEO, SOFIA, athlete, makeClass } from "@/components/attendance/testing";

import { alertText, mismatchText, toConfirmText, todayDetail, todaySummary, todayValue } from "./admin";

const present = athlete(SOFIA, "Sofía Ramírez", { status: "present" });
const absent = athlete(MATEO, "Mateo Gómez", { status: "absent" });
const unmarked = athlete(MATEO, "Mateo Gómez");

describe("today's classes", () => {
  it("counts who came among the marked athletes only (L67)", () => {
    const summary = todaySummary([
      makeClass({ athletes: [present, absent] }),
      makeClass({ startsAt: "18:00", athletes: [present, unmarked] }),
      makeClass({ startsAt: "20:00", athletes: [] }),
    ]);
    expect(summary).toEqual({ classes: 3, pending: 1, share: 67 });
    expect(todayValue(summary)).toBe("67 %");
    expect(todayDetail(summary)).toBe("3 clases · 1 por registrar");
  });

  it("has no percentage until someone is marked", () => {
    const summary = todaySummary([makeClass()]);
    expect(todayValue(summary)).toBe("Sin marcar");
    expect(todayDetail(summary)).toBe("1 clase · 1 por registrar");
  });

  it("shows 0 % when nobody came", () => {
    expect(todayValue(todaySummary([makeClass({ athletes: [absent] })]))).toBe("0 %");
  });

  it("says when there are no classes", () => {
    const summary = todaySummary([]);
    expect(todayValue(summary)).toBe("Sin clases");
    expect(todayDetail(summary)).toBeNull();
  });
});

describe("texts of the notes", () => {
  it("agree with the count", () => {
    expect(alertText("withoutPlan", 1)).toBe("1 deportista aún no tiene un plan.");
    expect(alertText("withoutPlan", 3)).toBe("3 deportistas aún no tienen un plan.");
    expect(alertText("withoutTerms", 1)).toBe("1 deportista no ha aceptado los términos vigentes.");
    expect(alertText("withoutTerms", 3)).toBe("3 deportistas no han aceptado los términos vigentes.");
    expect(alertText("minorMismatch", 2)).toBe(
      "La fecha de nacimiento de 2 deportistas no coincide con su marca de menor de edad.",
    );
    expect(toConfirmText(1)).toBe("1 comprobante espera confirmación.");
    expect(toConfirmText(6)).toBe("6 comprobantes esperan confirmación.");
  });

  it("say what is wrong with the mark", () => {
    expect(mismatchText({ isMinor: true })).toBe("Ya es mayor de edad y está marcada como menor.");
    expect(mismatchText({ isMinor: false })).toBe("Es menor de edad y está marcada como adulta.");
  });
});
