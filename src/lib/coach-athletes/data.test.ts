import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { toHealthColumns, toHealthData } from "@/lib/health/health-data";

import { scopeShortLabel } from "@/lib/training/scope";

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
const cheer = { name: "Porras", has_levels: false };
// With several levels, a group no longer says which one an athlete has (L84).
const group = { id: "g1", name: "Tarde", discipline_id: "gym", levels: [2, 3], recreational: true };
const porras = { id: "g2", name: "Porras", discipline_id: "cheer", levels: [], recreational: true };
const LEVEL_2 = { id: "e1", discipline_id: "gym", modality: "competitive", level: 2, disciplines: gym };
const LEVEL_3 = { ...LEVEL_2, id: "e2", level: 3 };
const LEVEL_4 = { ...LEVEL_2, id: "e3", level: 4 };
const RECREATIONAL = { ...LEVEL_2, id: "e4", modality: "recreational", level: null };
const CHEER = { ...RECREATIONAL, id: "e5", discipline_id: "cheer", disciplines: cheer };
const sofia = { id: SOFIA, first_name: "Sofía", first_surname: "Ramírez", enrollments: [LEVEL_2, CHEER] };
const NO_HEALTH = toHealthColumns(toHealthData(null));
const SPRAIN = [{ name: "Esguince", date: "2026-10" }];
const emergency = { emergency_name: "Marta Ruiz", emergency_phone: "3001234567" };

describe("listCoachAthletes", () => {
  it("lists each athlete once, by name, with the alert and never what it is", async () => {
    const { client } = clientWith({
      data: [
        { groups: porras, profiles: { ...sofia, personal_data: emergency, health_data: { ...NO_HEALTH, allergies: "Penicilina" } } },
        { groups: group, profiles: { id: "2", first_name: "Ángela", first_surname: "Gómez", enrollments: [LEVEL_3], personal_data: null, health_data: null } },
        { groups: group, profiles: { ...sofia, personal_data: emergency, health_data: { ...NO_HEALTH, allergies: "Penicilina" } } },
      ],
    });
    const athletes = await listCoachAthletes(client, COACH, TODAY);
    expect(athletes.map(({ name, emergency, hasHealthAlert, training }) => [name, emergency?.phone, hasHealthAlert, training.length])).toEqual([
      ["Ángela Gómez", undefined, false, 1],
      ["Sofía Ramírez", "3001234567", true, 2],
    ]);
    expect(JSON.stringify(athletes)).not.toContain("Penicilina");
  });

  it.each([
    ["her own level, not the others of the group", [group], [LEVEL_3], ["Nivel 3"]],
    ["both, when the group takes both", [group], [LEVEL_2, RECREATIONAL], ["Nivel 2", "Recreativo"]],
    ["once, in two groups", [group, { ...group, id: "g3" }], [LEVEL_2], ["Nivel 2"]],
    ["nothing of a discipline that she trains with another coach", [group], [LEVEL_2, CHEER], ["Nivel 2"]],
    ["the level she has now, although the group does not take it", [group], [LEVEL_4], ["Nivel 4"]],
  ])("says %s", async (_case, groups, enrollments, labels) => {
    const profiles = { ...sofia, enrollments, personal_data: null, health_data: null };
    const { client } = clientWith({ data: groups.map((item) => ({ groups: item, profiles })) });
    const [athlete] = await listCoachAthletes(client, COACH, TODAY);
    expect(athlete.training.map(scopeShortLabel)).toEqual(labels);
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
      health_data: { ...NO_HEALTH, allergies: "Penicilina", eps: "Sanitas", blood_type: "O+", injuries: SPRAIN },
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
      health: { ...toHealthData(null), allergies: "Penicilina", eps: "Sanitas", bloodType: "O+", injuries: SPRAIN },
    });
    expect(athlete?.groups.map(({ name, slots }) => [name, slots.map(({ weekday }) => weekday)])).toEqual([
      ["Porras", []],
      ["Tarde", [2, 4]],
    ]);
    expect(athlete?.training.map(scopeShortLabel)).toEqual(["Nivel 2", "Porras"]);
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
