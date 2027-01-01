import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { INJURY_MESSAGES } from "@/lib/health/injuries";
import { EMPTY_STEP_VALUES, MESSAGES } from "@/lib/onboarding/schema";

import { saveSection, saveStaff } from "./edit-account";
import { IDENTITY_MESSAGES } from "./identity-schema";

const ID = "33333333-3333-4333-8333-333333333333";

type Table = "profiles" | "personal_data" | "health_data" | "guardians" | "consents";
type Row = Record<string, unknown>;

/** Rows of one person; every write is recorded as [table, operation, values]. */
function clientWith(
  rows: Partial<Record<Table, Row[]>>,
  error: { code: string; message: string } | null = null,
  answer = "saved",
) {
  const writes: unknown[][] = [];
  const rpc = vi.fn(async () => ({ data: error ? null : answer, error }));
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
    const reply = () => ({ data: isWrite && error ? null : found, error: isWrite ? error : null });
    const one = async () => ({ ...reply(), data: found[0] ?? null });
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
      then: (resolve: (value: unknown) => void) => resolve(reply()),
    };
    return query;
  };
  return { rpc, client: { from, rpc } as unknown as Parameters<typeof saveSection>[0], writes };
}

const MINOR = { profiles: [{ is_minor: true, second_name: null, second_surname: "Gómez" }] };
const MAIN = { id: "main", is_primary: true };
const guardian = { ...EMPTY_STEP_VALUES.acudiente, phone: "310 000 0001" };
const secondValues = {
  hasSecond: true,
  secondFirstName: "Luis",
  secondFirstSurname: "Ramírez",
  secondRelationship: "Padre",
  secondPhone: "3120000002",
};

const SEEN = { phone: "3000000000" };

describe("saveSection: what an admin also corrects (ADR-0035, L96)", () => {
  const sent = (section: string, values: unknown) => [
    "save_athlete_contact",
    { p_athlete_id: ID, p_section: section, p_seen: SEEN, p_values: values },
  ];

  it("guardian: only the phone of the main one, whatever name the request brings", async () => {
    const { client, rpc, writes } = clientWith({ ...MINOR, guardians: [MAIN] });
    const values = { ...guardian, firstName: "Otra", firstSurname: "Persona", relationship: "Otro" };
    expect(await saveSection(client, ID, "acudiente", values, SEEN)).toEqual({ status: "saved" });
    expect(rpc).toHaveBeenCalledWith(...sent("acudiente", { phone: "3100000001", second: null }));
    expect(writes).toEqual([]);
  });

  it("guardian: the whole second one", async () => {
    const { client, rpc } = clientWith({ ...MINOR, guardians: [MAIN] });
    await saveSection(client, ID, "acudiente", { ...guardian, ...secondValues }, SEEN);
    const second = expect.objectContaining({ full_name: "Luis Ramírez", relationship: "Padre", phone: "3120000002" });
    expect(rpc).toHaveBeenCalledWith(...sent("acudiente", { phone: "3100000001", second }));
  });

  it("requires the phone and the data of the second one", async () => {
    const { client, rpc } = clientWith({ ...MINOR, guardians: [MAIN] });
    const values = { ...guardian, ...secondValues, phone: "", secondFirstName: "" };
    expect(await saveSection(client, ID, "acudiente", values, SEEN)).toEqual({
      status: "invalid",
      fieldErrors: { phone: MESSAGES.guardianPhoneRequired, secondFirstName: MESSAGES.firstNameRequired },
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("contact: the phone and the address, which she cannot leave out", async () => {
    const { client, rpc } = clientWith({});
    const contact = {
      ...EMPTY_STEP_VALUES.contacto,
      phone: "300 123 4567",
      roadType: "other",
      addressOther: "Vereda La Aguadita",
      neighborhood: "Centro",
      city: "Fusagasugá",
    };
    expect(await saveSection(client, ID, "contacto", contact, SEEN)).toEqual({ status: "saved" });
    const values = expect.objectContaining({ phone: "3001234567", address: "Vereda La Aguadita", city: "Fusagasugá" });
    expect(rpc).toHaveBeenCalledWith(...sent("contacto", values));
    const without = { ...EMPTY_STEP_VALUES.contacto, hasAddress: false };
    expect(await saveSection(client, ID, "contacto", without, SEEN)).toMatchObject({ status: "invalid" });
  });

  it.each([
    ["changed", { status: "changed" }],
    ["in_progress", { status: "filling-in" }],
    ["not_found", { status: "error" }],
  ])("the database answers %s", async (answer, result) => {
    const { client } = clientWith({}, null, answer);
    const emergency = {
      ...EMPTY_STEP_VALUES.emergencia,
      emergencyFirstName: "Rosa",
      emergencyFirstSurname: "Díaz",
      emergencyPhone: "3105550104",
    };
    expect(await saveSection(client, ID, "emergencia", emergency, SEEN)).toEqual(result);
  });

  it("asks for the whole guardian when the account became a minor without one", async () => {
    const { client } = clientWith({ ...MINOR, guardians: [] });
    expect(await saveSection(client, ID, "acudiente", guardian, null)).toMatchObject({
      status: "invalid",
      fieldErrors: { firstName: MESSAGES.firstNameRequired, relationship: MESSAGES.relationshipRequired },
    });
  });

  it("who accepted the terms is known, so only her phone is asked (L101)", async () => {
    const { client, rpc, writes } = clientWith({ ...MINOR, guardians: [], consents: [{ id: 1 }] });
    expect(await saveSection(client, ID, "acudiente", guardian, SEEN)).toEqual({ status: "saved" });
    expect(rpc).toHaveBeenCalledWith(...sent("acudiente", { phone: "3100000001", second: null }));
    expect(writes).toEqual([]);
  });

  it("an adult has no guardian", async () => {
    const { client, writes } = clientWith({ profiles: [{ is_minor: false }], guardians: [] });
    expect(await saveSection(client, ID, "acudiente", guardian, null)).toEqual({ status: "error" });
    expect(writes).toEqual([]);
  });
});

describe("saveSection: what is only hers", () => {
  it("birth date: fills in the missing second name and never replaces a registered one", async () => {
    const { client, writes } = clientWith(MINOR);
    const values = { secondName: "Lucía", secondSurname: "Otro", birthDate: "2014-03-14" };
    expect(await saveSection(client, ID, "identidad", values, null)).toEqual({ status: "saved" });
    expect(writes).toEqual([
      ["profiles", "update", { second_name: "Lucía" }],
      ["personal_data", "upsert", { birth_date: "2014-03-14", preloaded_at: null, profile_id: ID }],
    ]);
  });

  const EMPTY_HEALTH = {
    eps: null,
    blood_type: null,
    allergies: null,
    medications: null,
    conditions: null,
    injuries: null,
    medical_conditions: null,
  };
  const SPRAIN = { name: "Esguince", month: "10", year: "2026", day: "" };
  const withSprain = { ...EMPTY_STEP_VALUES.salud, hasInjuries: true, injuries: [SPRAIN] };

  it("health data can be emptied", async () => {
    const { client, writes } = clientWith({});
    expect(await saveSection(client, ID, "salud", EMPTY_STEP_VALUES.salud, null)).toEqual({ status: "saved" });
    expect(writes).toEqual([
      [
        "health_data",
        "upsert",
        { profile_id: ID, ...EMPTY_HEALTH },
      ],
    ]);
  });

  it("health: an older copy of the form never empties what was saved since (L101)", async () => {
    const { client, writes } = clientWith({ health_data: [{ ...EMPTY_HEALTH, allergies: "Penicilina" }] });
    expect(await saveSection(client, ID, "salud", EMPTY_STEP_VALUES.salud, EMPTY_HEALTH)).toEqual({ status: "changed" });
    expect(writes).toEqual([]);
  });

  it("health: an injury saved meanwhile is a change, and sending the same one twice is not (L104)", async () => {
    // The database gives the keys of each injury in its own order.
    const row = { ...EMPTY_HEALTH, injuries: [{ date: "2026-10", name: "Esguince" }] };
    const other = clientWith({ health_data: [row] });
    expect(await saveSection(other.client, ID, "salud", EMPTY_STEP_VALUES.salud, EMPTY_HEALTH)).toEqual({ status: "changed" });
    const again = clientWith({ health_data: [row] });
    expect(await saveSection(again.client, ID, "salud", withSprain, EMPTY_HEALTH)).toEqual({ status: "saved" });
  });

  it("health: no injury is earlier than the birth date that is saved", async () => {
    const { client, writes } = clientWith({ personal_data: [{ birth_date: "2026-11-01" }] });
    expect(await saveSection(client, ID, "salud", withSprain, null)).toEqual({
      status: "invalid",
      fieldErrors: { "injuries.0.month": INJURY_MESSAGES.beforeBirth },
    });
    expect(writes).toEqual([]);
  });

  it("birth date: the same, and sending it twice is not a conflict", async () => {
    const values = { secondName: "", secondSurname: "", birthDate: "2014-03-14" };
    const other = clientWith({ ...MINOR, personal_data: [{ birth_date: "2013-01-01" }] });
    expect(await saveSection(other.client, ID, "identidad", values, { birth_date: null })).toEqual({ status: "changed" });
    expect(other.writes).toEqual([]);
    const again = clientWith({ ...MINOR, personal_data: [{ birth_date: "2014-03-14" }] });
    expect(await saveSection(again.client, ID, "identidad", values, { birth_date: null })).toEqual({ status: "saved" });
  });

  it("fails with the table and the code, never with what she wrote", async () => {
    const { client } = clientWith({}, { code: "42501", message: "Failing row contains (Penicilina)" });
    await expect(
      saveSection(client, ID, "salud", { ...EMPTY_STEP_VALUES.salud, allergies: "Penicilina" }, null),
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
