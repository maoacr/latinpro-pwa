import { describe, expect, it } from "vitest";

import type { TrainingLabelSource } from "@/lib/training/scope";

import { filterAthletes, hasHealthAlert, hasHealthData, isReported, phoneText, telHref, trainingFilters } from "./athletes";
import { coachAthletePath, parseCoachAthleteTab } from "./paths";

const level = (value: number | null): TrainingLabelSource => ({
  discipline: "Gimnasia artística",
  hasLevels: true,
  modality: value === null ? "recreational" : "competitive",
  level: value,
});
const porras: TrainingLabelSource = { discipline: "Porras", hasLevels: false, modality: "recreational", level: null };
const NOTHING = { allergies: null, conditions: null, medications: null };

describe("health alerts", () => {
  it.each([null, "", "   ", "-", "No", "NINGUNA", "Ninguno.", "n/a", "No aplica", "nada"])("%j reports nothing", (answer) =>
    expect(isReported(answer)).toBe(false),
  );

  it.each(["Penicilina", "Asma", "No puede comer maní", "Ninguna, solo al polvo", "no sé", "¿?a"])(
    "%j is a report: when in doubt, it alerts",
    (answer) => expect(isReported(answer)).toBe(true),
  );

  it("alerts for an allergy, a condition or a medication", () => {
    expect(hasHealthAlert(NOTHING)).toBe(false);
    expect(hasHealthAlert({ ...NOTHING, allergies: "Ninguna", medications: "Salbutamol" })).toBe(true);
    expect(hasHealthAlert({ ...NOTHING, conditions: "Asma" })).toBe(true);
  });

  it("tells who answered nothing from who has nothing", () => {
    const empty = { ...NOTHING, eps: null, bloodType: null };
    expect(hasHealthData(empty)).toBe(false);
    expect(hasHealthData({ ...empty, allergies: "Ninguna" })).toBe(true);
    expect(hasHealthData({ ...empty, bloodType: "O+" })).toBe(true);
  });
});

describe("phones", () => {
  it("calls a Colombian mobile with its country code and any other as it is", () => {
    expect(telHref("3001234567")).toBe("tel:+573001234567");
    expect(telHref("+34 600 11 22 33")).toBe("tel:+34600112233");
    expect(phoneText("3001234567")).toBe("300 123 4567");
    expect(phoneText("6011234")).toBe("6011234");
  });
});

describe("search and level filter", () => {
  const sofia = { name: "Sofía Ramírez", training: [level(2), porras] };
  const mateo = { name: "Mateo Gómez", training: [level(null)] };
  const valentina = { name: "Valentina Muñoz", training: [level(0)] };
  const all = [sofia, mateo, valentina];
  const search = (query: string, training: string | null = null) => filterAthletes(all, { query, training });

  it("finds by the beginning of any word, without accents nor order", () => {
    expect(search("sofia")).toEqual([sofia]);
    expect(search("  GOM mat ")).toEqual([mateo]);
    expect(search("munoz")).toEqual([valentina]);
    expect(search("fia")).toEqual([]);
    expect(search("")).toEqual(all);
    expect(search("%,(")).toEqual(all);
  });

  it("filters by what she trains with this coach", () => {
    expect(trainingFilters(all)).toEqual(["Prenivel", "Nivel 2", "Recreativo", "Porras"]);
    expect(search("", "Porras")).toEqual([sofia]);
    expect(search("mateo", "Porras")).toEqual([]);
  });
});

describe("addresses", () => {
  it("opens the summary unless the address asks for a tab that exists", () => {
    expect(coachAthletePath("x")).toBe("/entrenador/deportistas/x");
    expect(coachAthletePath("x", "asistencia")).toBe("/entrenador/deportistas/x?tab=asistencia");
    expect(parseCoachAthleteTab("asistencia")).toBe("asistencia");
    expect(parseCoachAthleteTab("pagos")).toBe("resumen");
    expect(parseCoachAthleteTab(["asistencia", "x"])).toBe("resumen");
    expect(parseCoachAthleteTab(undefined)).toBe("resumen");
  });
});
