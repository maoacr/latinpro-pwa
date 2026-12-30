import { describe, expect, it } from "vitest";

import { colombianHolidays, upcomingHolidays } from "./holidays";

describe("colombianHolidays", () => {
  it("has the 19 holidays of 2027, with the moved ones on Monday", () => {
    expect(colombianHolidays(2027).map(({ date }) => date.slice(5))).toEqual([
      "01-01", "01-11", "03-22", "03-25", "03-26", "05-01", "05-10", "05-31", "06-07", "07-05",
      "07-12", "07-20", "08-07", "08-16", "10-18", "11-01", "11-15", "12-08", "12-25",
    ]);
  });

  it("adds July 9 only from 2026 on", () => {
    const names = (year: number) => colombianHolidays(year).map(({ name }) => name);
    expect(names(2025)).toHaveLength(18);
    expect(names(2025)).not.toContain("Virgen de Chiquinquirá");
    expect(colombianHolidays(2026)).toContainEqual({ date: "2026-07-13", name: "Virgen de Chiquinquirá" });
  });

  it("keeps a holiday that already is a Monday", () => {
    // June 29, 2026 is a Monday.
    expect(colombianHolidays(2026)).toContainEqual({ date: "2026-06-29", name: "San Pedro y San Pablo" });
  });
});

describe("upcomingHolidays", () => {
  it("goes on into the next year, today included", () => {
    expect(upcomingHolidays("2026-12-25", 20)).toEqual([
      { date: "2026-12-25", name: "Navidad" },
      { date: "2027-01-01", name: "Año Nuevo" },
      { date: "2027-01-11", name: "Día de los Reyes Magos" },
    ]);
  });
});
