import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { loadAcceptances, loadAthleteHealth, loadAthleteRecord } from "./record";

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
      state: "complete",
    });
    expect(Object.keys(selected).sort()).toEqual(["consents", "guardians", "personal_data"]);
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

it("loadAthleteHealth: nothing answered is null in every field", async () => {
  expect(await loadAthleteHealth(clientWith({}).client, "id")).toEqual({
    allergies: null,
    conditions: null,
    medications: null,
    eps: null,
    bloodType: null,
  });
});
