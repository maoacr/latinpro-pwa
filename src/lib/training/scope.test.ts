import { describe, expect, it } from "vitest";

import {
  LEVELS,
  asksModality,
  changeScope,
  compareLevels,
  levelName,
  parseLevel,
  scopeLabel,
  scopeShortLabel,
} from "./scope";

const GYM = { id: "gym", name: "Gimnasia artística", hasLevels: true };
const CHEER = { id: "cheer", name: "Porras", hasLevels: false };
const DISCIPLINES = [GYM, CHEER];

describe("levels (ADR-0009, L65)", () => {
  it("starts with Prenivel, below level 1", () => {
    expect(LEVELS.map(levelName)).toEqual(["Prenivel", "Nivel 1", "Nivel 2", "Nivel 3", "Nivel 4", "Nivel 5"]);
  });

  it("reads a level, and an empty value is not Prenivel", () => {
    expect(parseLevel("0")).toBe(0);
    expect(parseLevel(" 5 ")).toBe(5);
    for (const value of ["", " ", "6", "-1", "1.0", "x"]) expect(parseLevel(value)).toBeNull();
  });

  it("sorts what has no level at the end", () => {
    expect([null, 3, 0, 1].toSorted(compareLevels)).toEqual([0, 1, 3, null]);
  });
});

describe("scope labels", () => {
  const gym = { discipline: GYM.name, hasLevels: true };
  const cheer = { discipline: CHEER.name, hasLevels: false, modality: "recreational", level: null } as const;

  it("names the level and the discipline", () => {
    expect(scopeLabel({ ...gym, modality: "competitive", level: 0 })).toBe("Prenivel · Gimnasia artística");
    expect(scopeLabel({ ...gym, modality: "recreational", level: null })).toBe("Recreativo · Gimnasia artística");
    expect(scopeShortLabel({ ...gym, modality: "competitive", level: 2 })).toBe("Nivel 2");
  });

  it("names a discipline without levels only by its name, never as recreational", () => {
    expect(scopeLabel(cheer)).toBe("Porras");
    expect(scopeShortLabel(cheer)).toBe("Porras");
  });
});

describe("changeScope", () => {
  const values = { disciplineId: GYM.id, modality: "competitive", level: "2", name: "kept" };

  it("asks modality except in a discipline without levels", () => {
    expect(asksModality(DISCIPLINES, GYM.id)).toBe(true);
    expect(asksModality(DISCIPLINES, "")).toBe(true);
    expect(asksModality(DISCIPLINES, CHEER.id)).toBe(false);
  });

  it("clears the level when the modality has none", () => {
    expect(changeScope(values, "modality", "recreational", DISCIPLINES)).toEqual({
      ...values,
      modality: "recreational",
      level: "",
    });
  });

  it("stores Porras as recreational without a level, and asks again when leaving it", () => {
    const cheer = changeScope(values, "disciplineId", CHEER.id, DISCIPLINES);
    expect(cheer).toEqual({ ...values, disciplineId: CHEER.id, modality: "recreational", level: "" });
    expect(changeScope(cheer, "disciplineId", GYM.id, DISCIPLINES)).toMatchObject({ modality: "", level: "" });
  });

  it("keeps modality and level when the discipline is chosen last", () => {
    expect(changeScope({ ...values, disciplineId: "" }, "disciplineId", GYM.id, DISCIPLINES)).toEqual(values);
  });
});
