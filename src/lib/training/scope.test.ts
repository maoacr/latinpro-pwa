import { describe, expect, it } from "vitest";

import {
  LEVELS,
  admitsLevel,
  asksModality,
  changeGroupDiscipline,
  changeScope,
  compareGroupLevels,
  compareLevels,
  groupLevelLabel,
  groupLevelsLabel,
  groupShortLabel,
  levelName,
  parseLevel,
  scopeLabel,
  scopeShortLabel,
  toGroupLevelValues,
  toGroupLevels,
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

describe("groups with one or more levels (L84)", () => {
  const group = (levels: number[], recreational = false) => ({ levels, recreational });

  it.each([
    [group([2]), "Nivel 2"],
    [group([0]), "Prenivel"],
    [group([], true), "Recreativo"],
    [group([2, 3]), "Niveles 2 y 3"],
    [group([2, 3, 5]), "Niveles 2, 3 y 5"],
    [group([2, 3, 4, 5]), "Niveles 2 a 5"],
    [group([2, 3, 4, 5], true), "Niveles 2 a 5, Recreativo"],
    [group([0, 1]), "Prenivel, Nivel 1"],
    [group([0, 1, 2, 3], true), "Prenivel, Niveles 1 a 3, Recreativo"],
  ])("names %j as %s", (levels, label) => {
    expect(groupLevelsLabel(levels)).toBe(label);
  });

  it("names Porras only by its name", () => {
    const cheer = { ...group([], true), discipline: CHEER.name, hasLevels: false };
    expect(groupLevelLabel(cheer)).toBeNull();
    expect(groupShortLabel(cheer)).toBe("Porras");
  });

  it("admits each of its levels, and Recreativo only when it is chosen", () => {
    const mixed = group([0, 3], true);
    expect(admitsLevel(mixed, { modality: "competitive", level: 0 })).toBe(true);
    expect(admitsLevel(mixed, { modality: "competitive", level: 2 })).toBe(false);
    expect(admitsLevel(mixed, { modality: "competitive", level: null })).toBe(false);
    expect(admitsLevel(mixed, { modality: "recreational", level: null })).toBe(true);
    expect(admitsLevel(group([0, 3]), { modality: "recreational", level: null })).toBe(false);
  });

  it("sorts by the first level, with only Recreativo at the end", () => {
    const groups = [group([], true), group([2, 3]), group([0, 5]), group([1], true)];
    expect(groups.toSorted(compareGroupLevels).map(groupLevelsLabel)).toEqual([
      "Prenivel, Nivel 5", "Nivel 1, Recreativo", "Niveles 2 y 3", "Recreativo",
    ]);
  });

  it("goes from the toggles of the form to what is stored and back", () => {
    const stored = toGroupLevels(["recreational", "5", "0", "x"]);
    expect(stored).toEqual(group([0, 5], true));
    expect(toGroupLevelValues(stored)).toEqual(["0", "5", "recreational"]);
  });

  it("stores Porras as recreational, and starts without levels when leaving it", () => {
    const values = { disciplineId: GYM.id, levels: ["2", "3"] };
    const cheer = changeGroupDiscipline(values, CHEER.id, DISCIPLINES);
    expect(cheer).toEqual({ disciplineId: CHEER.id, levels: ["recreational"] });
    expect(changeGroupDiscipline(cheer, GYM.id, DISCIPLINES).levels).toEqual([]);
    expect(changeGroupDiscipline({ ...values, disciplineId: "" }, GYM.id, DISCIPLINES).levels).toEqual(["2", "3"]);
  });
});
