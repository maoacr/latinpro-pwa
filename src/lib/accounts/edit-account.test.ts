import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { EMPTY_STEP_VALUES, MESSAGES } from "@/lib/onboarding/schema";

import { saveSection, saveStaff } from "./edit-account";
import { IDENTITY_MESSAGES } from "./identity-schema";

const ID = "33333333-3333-4333-8333-333333333333";

type Table = "profiles" | "personal_data" | "health_data" | "guardians" | "consents";
type Row = Record<string, unknown>;

/** Rows of one person; every write is recorded as [table, operation, values]. */
function clientWith(rows: Partial<Record<Table, Row[]>>, error: { code: string; message: string } | null = null) {
  const writes: unknown[][] = [];
  const from = (table: Table) => {
    let found = rows[table] ?? [];
    let isWrite = false;
    const write =
      (operation: string) =>
      (values?: unknown) => {
        isWrite = true;
        writes.push([table, operation, values]);
        return query;
      };
    const answer = () => ({ data: isWrite && error ? null : found, error: isWrite ? error : null });
    const one = async () => ({ ...answer(), data: found[0] ?? null });
    const query = {
      select: () => query,
      eq: (column: string, value: unknown) => {
        // A row says nothing about its owner: every query must ask for her.
        if (["id", "profile_id", "athlete_id"].includes(column)) expect([ID, "main", "second"]).toContain(value);
        else found = found.filter((row) => row[column] === value);
        return query;
      },
      not: () => query,
      order: () => query,
      limit: () => query,
      single: one,
      maybeSingle: one,
      insert: write("insert"),
      update: write("update"),
      upsert: write("upsert"),
      delete: write("delete"),
      then: (resolve: (value: unknown) => void) => resolve(answer()),
    };
    return query;
  };
  return { client: { from } as unknown as Parameters<typeof saveSection>[0], writes };
}

const MINOR = { profiles: [{ is_minor: true, second_name: null, second_surname: "Gómez" }] };
const MAIN = { id: "main", is_primary: true };
const SECOND = { id: "second", is_primary: false };
const guardian = { ...EMPTY_STEP_VALUES.acudiente, phone: "310 000 0001" };
const secondValues = {
  hasSecond: true,
  secondFirstName: "Luis",
  secondFirstSurname: "Ramírez",
  secondRelationship: "Padre",
  secondPhone: "3120000002",
};

describe("saveSection: guardian (ADR-0021, ADR-0022)", () => {
  it("changes only the phone of the main guardian, whatever name the request brings", async () => {
    const { client, writes } = clientWith({ ...MINOR, guardians: [MAIN] });
    const values = { ...guardian, firstName: "Otra", firstSurname: "Persona", relationship: "Otro" };
    expect(await saveSection(client, ID, "acudiente", values)).toEqual({ status: "saved" });
    expect(writes).toEqual([["guardians", "update", { phone: "3100000001" }]]);
  });

  it("adds, changes and removes the second one", async () => {
    const added = clientWith({ ...MINOR, guardians: [MAIN] });
    await saveSection(added.client, ID, "acudiente", { ...guardian, ...secondValues });
    expect(added.writes[1]).toEqual([
      "guardians",
      "insert",
      expect.objectContaining({ athlete_id: ID, full_name: "Luis Ramírez", phone: "3120000002", is_primary: false }),
    ]);

    const changed = clientWith({ ...MINOR, guardians: [MAIN, SECOND] });
    await saveSection(changed.client, ID, "acudiente", { ...guardian, ...secondValues });
    expect(changed.writes[1]).toEqual(["guardians", "update", expect.objectContaining({ full_name: "Luis Ramírez" })]);

    const removed = clientWith({ ...MINOR, guardians: [MAIN, SECOND] });
    await saveSection(removed.client, ID, "acudiente", guardian);
    expect(removed.writes[1]).toEqual(["guardians", "delete", undefined]);
  });

  it("requires the phone and the data of the second one", async () => {
    const { client, writes } = clientWith({ ...MINOR, guardians: [MAIN] });
    const values = { ...guardian, ...secondValues, phone: "", secondFirstName: "" };
    expect(await saveSection(client, ID, "acudiente", values)).toEqual({
      status: "invalid",
      fieldErrors: { phone: MESSAGES.guardianPhoneRequired, secondFirstName: MESSAGES.firstNameRequired },
    });
    expect(writes).toEqual([]);
  });

  it("asks for the whole guardian when the account became a minor without one", async () => {
    const { client } = clientWith({ ...MINOR, guardians: [] });
    expect(await saveSection(client, ID, "acudiente", guardian)).toMatchObject({
      status: "invalid",
      fieldErrors: { firstName: MESSAGES.firstNameRequired, relationship: MESSAGES.relationshipRequired },
    });
  });

  it("an adult has no guardian", async () => {
    const { client, writes } = clientWith({ profiles: [{ is_minor: false }], guardians: [] });
    expect(await saveSection(client, ID, "acudiente", guardian)).toEqual({ status: "error" });
    expect(writes).toEqual([]);
  });
});

describe("saveSection: the rest", () => {
  it("birth date: fills in the missing second name and never replaces a registered one", async () => {
    const { client, writes } = clientWith(MINOR);
    const values = { secondName: "Lucía", secondSurname: "Otro", birthDate: "2014-03-14" };
    expect(await saveSection(client, ID, "identidad", values)).toEqual({ status: "saved" });
    expect(writes).toEqual([
      ["profiles", "update", { second_name: "Lucía" }],
      ["personal_data", "upsert", { birth_date: "2014-03-14", preloaded_at: null, profile_id: ID }],
    ]);
  });

  it("health data can be emptied", async () => {
    const { client, writes } = clientWith({});
    expect(await saveSection(client, ID, "salud", EMPTY_STEP_VALUES.salud)).toEqual({ status: "saved" });
    expect(writes).toEqual([
      [
        "health_data",
        "upsert",
        { profile_id: ID, eps: null, blood_type: null, allergies: null, conditions: null, medications: null },
      ],
    ]);
  });

  it("fails with the table and the code, never with what she wrote", async () => {
    const { client } = clientWith({}, { code: "42501", message: "Failing row contains (Penicilina)" });
    await expect(
      saveSection(client, ID, "salud", { ...EMPTY_STEP_VALUES.salud, allergies: "Penicilina" }),
    ).rejects.toThrow(/^health_data: 42501$/);
  });
});

describe("saveStaff (ADR-0035)", () => {
  const values = { firstName: "Laura", secondName: "Inés", firstSurname: "Pérez", secondSurname: "", phone: "300 123 4567" };

  it("a coach changes her phone and fills in what is missing of her name", async () => {
    const { client, writes } = clientWith({ profiles: [{ second_name: null, second_surname: null }] });
    expect(await saveStaff(client, ID, "coach", { ...values, firstName: "Otra" })).toEqual({ status: "saved" });
    expect(writes).toEqual([
      ["profiles", "update", { second_name: "Inés" }],
      ["personal_data", "upsert", { phone: "3001234567", profile_id: ID }],
    ]);
  });

  it("an admin corrects her own names; the phone is optional", async () => {
    const { client, writes } = clientWith({});
    expect(await saveStaff(client, ID, "admin", { ...values, phone: "" })).toEqual({ status: "saved" });
    expect(writes).toEqual([
      ["profiles", "update", { first_name: "Laura", second_name: "Inés", first_surname: "Pérez", second_surname: null }],
      ["personal_data", "upsert", { phone: null, profile_id: ID }],
    ]);
  });

  it("checks the values", async () => {
    const { client, writes } = clientWith({});
    expect(await saveStaff(client, ID, "admin", { ...values, firstName: " ", phone: "123" })).toEqual({
      status: "invalid",
      fieldErrors: { firstName: IDENTITY_MESSAGES.firstNameRequired, phone: MESSAGES.phoneInvalid },
    });
    expect(writes).toEqual([]);
  });
});
