import { describe, expect, it } from "vitest";

import {
  EMPTY_INJURY,
  INJURY_MESSAGES,
  UNKNOWN_MONTH,
  byMostRecent,
  changeInjury,
  dayOptions,
  injuryDateText,
  injuryProblems,
  readInjuries,
  timeSince,
  toInjury,
  toInjuryValues,
  yearOptions,
} from "./injuries";

const TODAY = "2027-01-15";
const limits = { today: TODAY, birthDate: "2014-03-14" };
const sprain = { name: "Esguince", month: "03", year: "2024", day: "" };

describe("the date has only what she remembers", () => {
  it.each(["2024", "2024-03", "2024-03-12"])("%s goes to the form and back", (date) => {
    expect(toInjury(toInjuryValues({ name: "Esguince", date }))).toEqual({ name: "Esguince", date });
  });

  it("a month she does not remember takes the day with it", () => {
    const written = { ...sprain, day: "12" };
    expect(changeInjury(written, "month", UNKNOWN_MONTH)).toEqual({ ...sprain, month: UNKNOWN_MONTH });
    expect(toInjury({ ...written, month: UNKNOWN_MONTH }).date).toBe("2024");
    expect(toInjuryValues({ name: "Esguince", date: "2024" }).month).toBe(UNKNOWN_MONTH);
  });

  it("a day that the new month does not have is left empty, and any other stays", () => {
    const last = { ...sprain, day: "31" };
    expect(changeInjury(last, "month", "04").day).toBe("");
    expect(changeInjury(last, "month", "05").day).toBe("31");
    expect(changeInjury({ ...sprain, month: "02", day: "29" }, "year", "2023").day).toBe("");
  });

  it("offers the days of the month, and the years since she was born", () => {
    expect(dayOptions(EMPTY_INJURY)).toEqual([]);
    expect(dayOptions({ month: "02", year: "2023" })).toHaveLength(28);
    expect(dayOptions({ month: "02", year: "" })).toHaveLength(29);
    expect(yearOptions(TODAY, "2024-05-01")).toEqual(["2027", "2026", "2025", "2024"]);
    expect(yearOptions(TODAY, null).at(-1)).toBe("1900");
  });
});

describe("injuryProblems", () => {
  it.each([
    ["with the month", sprain],
    ["with the day", { ...sprain, day: "12" }],
    ["with only the year, also the one she was born in", { ...sprain, month: UNKNOWN_MONTH, year: "2014" }],
    ["today", { ...sprain, year: "2027", month: "01", day: "15" }],
  ])("accepts an injury %s", (_, injury) => expect(injuryProblems(injury, limits)).toEqual({}));

  it("asks for the name, the month and the year, never for the day", () => {
    expect(injuryProblems({ ...EMPTY_INJURY, name: "  " }, limits)).toEqual({
      name: INJURY_MESSAGES.nameRequired,
      month: INJURY_MESSAGES.monthRequired,
      year: INJURY_MESSAGES.yearRequired,
    });
    expect(injuryProblems({ ...sprain, name: "x".repeat(121) }, limits)).toEqual({ name: INJURY_MESSAGES.nameTooLong });
  });

  it.each([
    ["the day", { year: "2027", month: "01", day: "16" }, { day: INJURY_MESSAGES.future }],
    ["the month", { year: "2027", month: "02", day: "" }, { month: INJURY_MESSAGES.future }],
    ["the year", { year: "2028", month: UNKNOWN_MONTH, day: "" }, { year: INJURY_MESSAGES.future }],
    ["the day", { year: "2014", month: "03", day: "13" }, { day: INJURY_MESSAGES.beforeBirth }],
    ["the month", { year: "2014", month: "02", day: "" }, { month: INJURY_MESSAGES.beforeBirth }],
    ["the year", { year: "2013", month: UNKNOWN_MONTH, day: "" }, { year: INJURY_MESSAGES.beforeBirth }],
  ])("marks %s that is out of her life", (_, date, problems) =>
    expect(injuryProblems({ name: "Esguince", ...date }, limits)).toEqual(problems),
  );

  it.each([{ month: "13" }, { year: "24" }, { month: "02", day: "30" }])("refuses a date that does not exist: %j", (date) =>
    expect(injuryProblems({ ...sprain, ...date }, limits)).toEqual({ year: INJURY_MESSAGES.dateInvalid }),
  );
});

it("puts the most recent first, and less detail after more", () => {
  const dates = ["2024", "2026-10", "2024-03", "2024-03-12"];
  expect(byMostRecent(dates.map((date) => ({ name: "x", date }))).map(({ date }) => date)).toEqual([
    "2026-10",
    "2024-03-12",
    "2024-03",
    "2024",
  ]);
});

it("reads what the database keeps: without any, an empty list", () => {
  expect(readInjuries(null)).toEqual([]);
  expect(readInjuries(undefined)).toEqual([]);
});

describe("how it reads", () => {
  it.each([
    ["2024-03-12", "12 de marzo de 2024"],
    ["2024-03", "marzo de 2024"],
    ["2024", "2024"],
  ])("%s is %s", (date, text) => expect(injuryDateText(date)).toBe(text));

  it.each([
    ["2027-01-15", "hoy"],
    ["2027-01-14", "ayer"],
    ["2026-12-16", "hace 30 días"],
    ["2026-12-15", "hace 1 mes"],
    ["2026-10-16", "hace 2 meses"],
    ["2026-01-16", "hace 11 meses"],
    ["2026-01-15", "hace 1 año"],
    ["2025-12-15", "hace 1 año y 1 mes"],
    ["2024-03-12", "hace 2 años y 10 meses"],
    ["2027-01", "este mes"],
    ["2026-12", "el mes pasado"],
    ["2026-10", "hace unos 3 meses"],
    ["2024-03", "hace 2 años y 10 meses"],
    ["2027", "este año"],
    ["2026", "el año pasado"],
    ["2023", "hace unos 4 años"],
  ])("%s was %s", (date, text) => expect(timeSince(date, TODAY)).toBe(text));
});
