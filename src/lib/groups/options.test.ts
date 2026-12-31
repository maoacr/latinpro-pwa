import { describe, expect, it } from "vitest";

import { groupAdmits } from "./options";

describe("groupAdmits (L84)", () => {
  const group = { disciplineId: "gym", levels: [2, 3], recreational: true };

  it("takes an athlete of any of its levels, in its discipline", () => {
    expect(groupAdmits(group, { disciplineId: "gym", modality: "competitive", level: 2 })).toBe(true);
    expect(groupAdmits(group, { disciplineId: "gym", modality: "competitive", level: 3 })).toBe(true);
    expect(groupAdmits(group, { disciplineId: "gym", modality: "recreational", level: null })).toBe(true);
    expect(groupAdmits(group, { disciplineId: "gym", modality: "competitive", level: 4 })).toBe(false);
    expect(groupAdmits(group, { disciplineId: "cheer", modality: "recreational", level: null })).toBe(false);
  });
});
