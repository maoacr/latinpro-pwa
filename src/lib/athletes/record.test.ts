import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { canChangeMainGuardian, loadAcceptances, loadAthleteHealth, loadAthleteRecord } from "./record";

type Client = Parameters<typeof loadAthleteRecord>[0];
type Answer = { data?: unknown; error?: { code: string; message: string } };

function clientWith(answers: Record<string, Answer>) {
  const selected: Record<string, string> = {};
  const client = {
    from: (table: string) => {
      const answer = { data: null, error: null, ...answers[table] };
      const query = Object.assign(Promise.resolve(answer), {
        select: (columns: string) => ((selected[table] = columns), query),
        eq: () => query,
        in: () => query,
        not: () => query,
        lte: () => query,
        order: () => query,
        limit: () => query,
        maybeSingle: async () => answer,
      });
      return query;
    },
  };
  return { client: client as unknown as Client, selected };
}

const personal = {
  birth_date: "2014-03-14",
  phone: null,
  address: "Calle 7 # 12 - 34",
  neighborhood: "Balmoral",
  city: "Fusagasugá",
  emergency_name: "Rosa Díaz",
  emergency_phone: "3105550104",
  completed_at: "2026-12-31T00:00:00Z",
};
const blank = Object.fromEntries(Object.keys(personal).map((key) => [key, null]));
const marta = { full_name: "Marta Ruiz", relationship: "Madre", phone: "3105550102", is_primary: true };

describe("loadAthleteRecord", () => {
  it("reads the people to call and her contact, never health nor the documents of anybody", async () => {
    const { client, selected } = clientWith({ personal_data: { data: personal }, guardians: { data: [marta] } });
    expect(await loadAthleteRecord(client, "id")).toEqual({
      birthDate: "2014-03-14",
      contact: { phone: null, address: "Calle 7 # 12 - 34", neighborhood: "Balmoral", city: "Fusagasugá" },
      emergency: { name: "Rosa Díaz", phone: "3105550104" },
      guardians: [{ name: "Marta Ruiz", relationship: "Madre", phone: "3105550102", isMain: true }],
      change: null,
      state: "complete",
    });
    expect(Object.keys(selected).sort()).toEqual(["consents", "guardian_changes", "guardians", "personal_data"]);
    expect(selected.consents).toBe("id");
    expect(selected.guardians).not.toContain("doc_number");
  });

  it.each([
    ["empty", null, [], null],
    ["empty", blank, [], null],
    ["preloaded", blank, [marta], null],
    ["preloaded", { ...blank, birth_date: "2014-03-14" }, [], null],
    ["in-progress", { ...blank, birth_date: "2014-03-14" }, [], { id: 1 }],
    ["in-progress", null, [], { id: 1 }],
  ])("%s", async (state, data, guardians, consent) => {
    const { client } = clientWith({
      personal_data: { data },
      guardians: { data: guardians },
      consents: { data: consent },
    });
    expect((await loadAthleteRecord(client, "id")).state).toBe(state);
  });

  it("an error carries the table and the code, never what the database said", async () => {
    const error = { code: "42501", message: "Marta Ruiz" };
    await expect(loadAthleteRecord(clientWith({ personal_data: { error }, guardians: { data: [] } }).client, "id")).rejects.toThrow(/^personal_data: 42501$/);
    await expect(loadAthleteHealth(clientWith({ health_data: { error } }).client, "id")).rejects.toThrow(/^health_data: 42501$/);
    await expect(loadAcceptances(clientWith({ legal_documents: { data: [] }, consents: { error } }).client, "id")).rejects.toThrow(/^consents: 42501$/);
  });
});

describe("canChangeMainGuardian (L102)", () => {
  const guardian = { name: "Marta Ruiz", relationship: "Madre", phone: "3105550102", isMain: true };
  const record = { state: "complete", guardians: [guardian], change: null, birthDate: "2014-03-14" } as const;
  const minor = { isMinor: true, status: "active" } as const;
  type Args = Parameters<typeof canChangeMainGuardian>;
  const can = (change: Partial<Args[0]> = {}, athlete: Partial<Args[1]> = {}) =>
    canChangeMainGuardian({ ...record, guardians: [guardian], ...change }, { ...minor, ...athlete }, "2026-12-31");

  it("an active minor who finished her first login", () => {
    expect(can()).toBe(true);
    expect(can({ birthDate: null })).toBe(true);
  });

  it.each<[string, Partial<Args[0]>, Partial<Args[1]>]>([
    ["before her first login", { state: "preloaded" }, {}],
    ["while she fills it in", { state: "in-progress" }, {}],
    ["with a change that waits", { change: {} as Args[0]["change"] }, {}],
    ["without a main guardian", { guardians: [{ ...guardian, isMain: false }] }, {}],
    ["when she turned 18", { birthDate: "2008-12-31" }, {}],
    ["as an adult", {}, { isMinor: false }],
    ["inactive", {}, { status: "inactive" }],
    ["retired", {}, { status: "retired" }],
  ])("not %s", (_, change, athlete) => expect(can(change, athlete)).toBe(false));
});

it("loadAthleteHealth: nothing reported", async () => {
  expect(await loadAthleteHealth(clientWith({}).client, "id")).toEqual({
    allergies: null,
    medications: null,
    eps: null,
    bloodType: null,
    injuries: [],
    medicalConditions: null,
    earlierText: null,
  });
});
