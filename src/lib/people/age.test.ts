import { describe, expect, it } from "vitest";

import { ageOn, contradictsMinorMark } from "./age";

const TODAY = "2026-12-31";

describe("contradictsMinorMark (ADR-0021, ADR-0022)", () => {
  it("is an adult from the day she turns 18", () => {
    expect(contradictsMinorMark("2008-12-31", true, TODAY)).toBe(true);
    expect(contradictsMinorMark("2009-01-01", true, TODAY)).toBe(false);
    expect(contradictsMinorMark("2008-12-31", false, TODAY)).toBe(false);
    expect(contradictsMinorMark("2009-01-01", false, TODAY)).toBe(true);
  });

  it("on February 29 counts from the 28th of a year without that day, like the database", () => {
    expect(contradictsMinorMark("2010-02-28", true, "2028-02-29")).toBe(true);
    expect(contradictsMinorMark("2010-03-01", true, "2028-02-29")).toBe(false);
  });

  it("says nothing without a date", () => {
    expect(contradictsMinorMark("", true, TODAY)).toBe(false);
  });
});

describe("ageOn", () => {
  it.each([
    ["2014-12-31", 12],
    ["2015-01-01", 11],
    ["2014-03-14", 12],
    ["2026-12-31", 0],
  ])("%s", (birthDate, years) => expect(ageOn(birthDate, "2026-12-31")).toBe(years));
});
