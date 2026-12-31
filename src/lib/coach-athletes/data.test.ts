import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { getCoachAthlete, listCoachAthletes } from "./data";

type Client = Parameters<typeof listCoachAthletes>[0];

const COACH = "11111111-1111-4111-8111-111111111111";
const SOFIA = "33333333-3333-4333-8333-333333333333";
const TODAY = "2026-12-30";

function clientWith(answer: { data?: unknown; error?: { code: string; message: string } }) {
  const calls: unknown[][] = [];
  const query = {
    select: (columns: string) => (calls.push(["select", columns]), query),
    eq: (...args: unknown[]) => (calls.push(["eq", ...args]), query),
    lte: (...args: unknown[]) => (calls.push(["lte", ...args]), query),
    or: (...args: unknown[]) => (calls.push(["or", ...args]), query),
    then: (resolve: (value: unknown) => void) => resolve({ data: answer.data ?? null, error: answer.error ?? null }),
  };
  return { client: { from: vi.fn(() => query) } as unknown as Client, calls };
}

const gym = { name: "Gimnasia artística", has_levels: true };
const group = { id: "g1", name: "Nivel 2 tarde", modality: "competitive", level: 2, disciplines: gym };
const porras = { id: "g2", name: "Porras", modality: "recreational", level: null, disciplines: { name: "Porras", has_levels: false } };
const sofia = { id: SOFIA, first_name: "Sofía", first_surname: "Ramírez" };
const emergency = { emergency_name: "Marta Ruiz", emergency_phone: "3001234567" };

describe("listCoachAthletes", () => {
  it("lists each athlete once, by name, with the alert and never what it is", async () => {
    const { client } = clientWith({
      data: [
        { groups: porras, profiles: { ...sofia, personal_data: emergency, health_data: { allergies: "Penicilina", conditions: null, medications: null } } },
        { groups: group, profiles: { id: "2", first_name: "Ángela", first_surname: "Gómez", personal_data: null, health_data: null } },
        { groups: group, profiles: { ...sofia, personal_data: emergency, health_data: { allergies: "Penicilina", conditions: null, medications: null } } },
      ],
    });
    const athletes = await listCoachAthletes(client, COACH, TODAY);
    expect(athletes.map(({ name, emergency, hasHealthAlert, training }) => [name, emergency?.phone, hasHealthAlert, training.length])).toEqual([
      ["Ángela Gómez", undefined, false, 1],
      ["Sofía Ramírez", "3001234567", true, 2],
    ]);
    expect(JSON.stringify(athletes)).not.toContain("Penicilina");
  });

  it("asks only for the groups she leads, on that day, of active athletes, without the document", async () => {
    const { client, calls } = clientWith({ data: [] });
    await listCoachAthletes(client, COACH, TODAY);
    expect(calls.slice(1)).toEqual([
      ["eq", "groups.coach_id", COACH],
      ["eq", "profiles.status", "active"],
      ["lte", "from_date", TODAY],
      ["or", `to_date.is.null,to_date.gte.${TODAY}`],
    ]);
    expect(calls[0][1]).not.toMatch(/doc_|username|photo|\*/);
  });

  it("throws the code alone, which is what reaches the logs", async () => {
    const { client } = clientWith({ error: { code: "57014", message: "Penicilina" } });
    await expect(listCoachAthletes(client, COACH, TODAY)).rejects.toThrow(/^athlete_group_memberships: 57014$/);
  });
});

describe("getCoachAthlete", () => {
  const read = (client: Client, athleteId = SOFIA) => getCoachAthlete(client, { athleteId, coachId: COACH, today: TODAY });

  it("joins her groups with this coach, her contact and her health data", async () => {
    const profiles = {
      ...sofia,
      personal_data: { ...emergency, phone: null, address: "Carrera 12 # 3-45", neighborhood: "Centro", city: "Fusagasugá" },
      health_data: { allergies: "Penicilina", conditions: null, medications: null, eps: "Sanitas", blood_type: "O+" },
    };
    const { client, calls } = clientWith({
      data: [
        { groups: { ...porras, schedules: [] }, profiles },
        { groups: { ...group, schedules: [{ weekday: 4, starts_at: "16:00:00", ends_at: "18:00:00" }, { weekday: 2, starts_at: "16:00:00", ends_at: "18:00:00" }] }, profiles },
      ],
    });
    const athlete = await read(client);
    expect(athlete).toMatchObject({
      name: "Sofía Ramírez",
      initials: "SR",
      emergency: { name: "Marta Ruiz", phone: "3001234567" },
      hasHealthAlert: true,
      contact: { phone: null, address: "Carrera 12 # 3-45", neighborhood: "Centro", city: "Fusagasugá" },
      health: { allergies: "Penicilina", eps: "Sanitas", bloodType: "O+", conditions: null, medications: null },
    });
    expect(athlete?.groups.map(({ name, slots }) => [name, slots.map(({ weekday }) => weekday)])).toEqual([
      ["Nivel 2 tarde", [2, 4]],
      ["Porras", []],
    ]);
    expect(calls).toContainEqual(["eq", "groups.coach_id", COACH]);
    expect(calls[0][1]).not.toMatch(/doc_|username|photo|\*/);
  });

  it("is nobody for an athlete of another coach or an address that is not an id", async () => {
    expect(await read(clientWith({ data: [] }).client)).toBeNull();
    const { client } = clientWith({ data: [] });
    expect(await read(client, "1 or 1=1")).toBeNull();
    expect(client.from).not.toHaveBeenCalled();
  });

  it("opens before she fills in her data", async () => {
    const { client } = clientWith({ data: [{ groups: { ...group, schedules: [] }, profiles: { ...sofia, personal_data: null, health_data: null } }] });
    expect(await read(client)).toMatchObject({ emergency: null, hasHealthAlert: false, contact: { phone: null }, health: { eps: null } });
  });
});
