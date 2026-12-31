import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({ callerIsActiveAdmin: vi.fn(), disciplinesAreActive: vi.fn() }));
vi.mock("@/lib/accounts/provision-account", () => ({ callerIsActiveAdmin: mocks.callerIsActiveAdmin }));
vi.mock("@/lib/athletes/create-athlete", () => ({ disciplinesAreActive: mocks.disciplinesAreActive }));

import { countGroupAthletes, deleteGroup, getGroup, listAthleteGroups, listSchedule, saveGroup } from "./groups";
import type { GroupInput } from "./schema";

type Client = Parameters<typeof saveGroup>[0];
type Answer = { data?: unknown; error?: { code: string; message: string } | null; count?: number };

const ID = "8f1d3c2a-6b4e-4c1d-9a7b-2e5f6a7b8c9d";
const DISCIPLINE = "7f1d3c2a-6b4e-4c1d-9a7b-2e5f6a7b8c9d";
const COACH = "6f1d3c2a-6b4e-4c1d-9a7b-2e5f6a7b8c9d";

const input: GroupInput = {
  name: "Nivel 2 tarde",
  disciplineId: DISCIPLINE,
  levels: [2, 3],
  recreational: false,
  coachId: COACH,
  slots: [{ weekday: 1, startsAt: "16:00", endsAt: "17:30" }],
};

/** Query builder whose every method chains, records its call and resolves to `answer`. */
function fakeClient(answer: Answer, rpcAnswer: Answer = {}) {
  const calls: Array<[string, ...unknown[]]> = [];
  const result = (from: Answer) => ({ data: from.data ?? null, error: from.error ?? null, count: from.count ?? null });
  const builder: Record<string, unknown> = {
    then: (resolve: (value: unknown) => unknown) => Promise.resolve(result(answer)).then(resolve),
  };
  for (const method of ["select", "eq", "is", "order", "delete", "maybeSingle"]) {
    builder[method] = (...args: unknown[]) => {
      calls.push([method, ...args]);
      return builder;
    };
  }
  const rpc = vi.fn(async () => result(rpcAnswer));
  const from = vi.fn(() => builder);
  return { client: { from, rpc } as unknown as Client, calls, rpc, from };
}

beforeEach(() => {
  mocks.callerIsActiveAdmin.mockReset().mockResolvedValue("admin-id");
  mocks.disciplinesAreActive.mockReset().mockResolvedValue(true);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("listAthleteGroups", () => {
  const group = {
    id: ID,
    name: "Nivel 2 tarde",
    discipline_id: DISCIPLINE,
    levels: [2],
    recreational: false,
    coach_id: COACH,
    disciplines: { name: "Gimnasia artística", has_levels: true },
    profiles: null,
    schedules: [],
  };

  it("leaves out a group that RLS hides from her, as after a level change", async () => {
    const { client } = fakeClient({ data: [{ groups: null }, { groups: group }] });
    expect((await listAthleteGroups(client, "athlete-id")).map(({ name }) => name)).toEqual(["Nivel 2 tarde"]);
  });

  it("asks for the newest first: it is the one that names her enrollment when two admit it (L84)", async () => {
    const { client, calls } = fakeClient({ data: [] });
    await listAthleteGroups(client, "athlete-id");
    expect(calls).toContainEqual(["order", "from_date", { ascending: false }]);
  });
});

describe("saveGroup", () => {
  it("creates the group and its slots with one call", async () => {
    const { client, rpc } = fakeClient({ count: 1 }, { data: { status: "saved", id: ID } });
    expect(await saveGroup(client, { id: null, input })).toEqual({ status: "saved" });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("save_group", {
      p_name: "Nivel 2 tarde",
      p_discipline_id: DISCIPLINE,
      p_coach_id: COACH,
      p_slots: [{ weekday: 1, starts_at: "16:00", ends_at: "17:30" }],
      p_levels: [2, 3],
      p_recreational: false,
      p_group_id: undefined,
      p_confirmed: undefined,
    });
  });

  it("names the weekdays whose hours do not fit in the ones of the academy", async () => {
    const { client } = fakeClient({ count: 1 }, { data: { status: "outside_hours", weekdays: [1] } });
    expect(await saveGroup(client, { id: null, input })).toEqual({ status: "outside-hours", weekdays: [1] });
  });

  it("says which levels cannot be taken away, with the athletes who are in the group (L84)", async () => {
    const levels = [{ modality: "competitive", level: 3, athletes: 2 }];
    const { client } = fakeClient({ count: 1 }, { data: { status: "level_in_use", levels } });
    expect(await saveGroup(client, { id: ID, input })).toEqual({ status: "level-in-use", levels });
  });

  it("asks before it takes the hour of booked classes, and sends the ones the admin saw", async () => {
    const asked = fakeClient({ count: 1 }, { data: { status: "confirm", classes: [] } });
    expect(await saveGroup(asked.client, { id: ID, input })).toEqual({
      status: "confirm",
      affected: { classes: [], groupClasses: [], groups: [] },
    });

    const confirmed = fakeClient({ count: 1 }, { data: { status: "saved", id: ID } });
    await saveGroup(confirmed.client, { id: ID, input, confirmation: { classIds: ["c"], makeup: null } });
    expect(confirmed.rpc).toHaveBeenCalledWith("save_group", expect.objectContaining({ p_confirmed: ["c"] }));
  });

  it("refuses a caller who is not an active admin", async () => {
    mocks.callerIsActiveAdmin.mockResolvedValue(null);
    const { client, rpc } = fakeClient({ count: 1 });
    expect(await saveGroup(client, { id: null, input })).toEqual({ status: "forbidden" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("reports an inactive discipline and an inactive coach on their field", async () => {
    const active = fakeClient({ count: 1 });
    mocks.disciplinesAreActive.mockResolvedValueOnce(false);
    expect(await saveGroup(active.client, { id: null, input })).toEqual({ status: "discipline-inactive" });

    const inactive = fakeClient({ count: 0 });
    expect(await saveGroup(inactive.client, { id: null, input })).toEqual({ status: "coach-inactive" });
    expect(inactive.calls).toContainEqual(["eq", "status", "active"]);
    expect(inactive.rpc).not.toHaveBeenCalled();
  });

  it.each([
    ["P0002", "not-found"],
    ["42501", "forbidden"],
    ["23514", "error"],
  ])("maps the database error %s to %s", async (code, status) => {
    const { client } = fakeClient({ count: 1 }, { error: { code, message: "x" } });
    expect(await saveGroup(client, { id: ID, input })).toEqual({ status });
  });

  it("treats an id that is not a uuid as an unknown group", async () => {
    const { client, rpc } = fakeClient({ count: 1 });
    expect(await saveGroup(client, { id: "1", input })).toEqual({ status: "not-found" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("answers error when a read fails", async () => {
    const { client } = fakeClient({ error: { code: "X", message: "down" } });
    expect(await saveGroup(client, { id: null, input })).toEqual({ status: "error" });
    expect(console.error).toHaveBeenCalledWith("saveGroup: profiles: down");
  });
});

describe("deleteGroup", () => {
  it("deletes the group", async () => {
    const { client, calls } = fakeClient({ data: { id: ID } });
    expect(await deleteGroup(client, ID)).toEqual({ status: "deleted" });
    expect(calls.slice(0, 2)).toEqual([["delete"], ["eq", "id", ID]]);
  });

  it("says when somebody deleted it first", async () => {
    expect(await deleteGroup(fakeClient({}).client, ID)).toEqual({ status: "not-found" });
  });

  it("refuses a caller who is not an active admin", async () => {
    mocks.callerIsActiveAdmin.mockResolvedValue(null);
    const { client, from } = fakeClient({ data: { id: ID } });
    expect(await deleteGroup(client, ID)).toEqual({ status: "forbidden" });
    expect(from).not.toHaveBeenCalled();
  });
});

describe("getGroup", () => {
  it("shapes the row: times without seconds and slots in week order", async () => {
    const { client } = fakeClient({
      data: {
        id: ID,
        name: "Nivel 2 tarde",
        discipline_id: DISCIPLINE,
        levels: [2],
        recreational: false,
        coach_id: COACH,
        disciplines: { name: "Gimnasia artística" },
        profiles: { first_name: "Laura", first_surname: "Pérez" },
        schedules: [
          { weekday: 3, starts_at: "16:00:00", ends_at: "17:30:00" },
          { weekday: 1, starts_at: "16:00:00", ends_at: "17:30:00" },
        ],
      },
    });
    expect(await getGroup(client, ID)).toMatchObject({
      coachName: "Laura Pérez",
      discipline: "Gimnasia artística",
      slots: [
        { weekday: 1, startsAt: "16:00", endsAt: "17:30" },
        { weekday: 3, startsAt: "16:00", endsAt: "17:30" },
      ],
    });
  });

  it("is null for an address that is not a uuid, without asking the database", async () => {
    const { client, from } = fakeClient({});
    expect(await getGroup(client, "abc")).toBeNull();
    expect(from).not.toHaveBeenCalled();
  });
});

describe("listSchedule", () => {
  const row = (over: object) => ({
    id: ID,
    name: "Prenivel",
    discipline_id: DISCIPLINE,
    levels: [0],
    recreational: false,
    coach_id: COACH,
    disciplines: { name: "Gimnasia artística", has_levels: true },
    profiles: { first_name: "Laura", first_surname: "Pérez" },
    schedules: [{ weekday: 2, starts_at: "16:00:00", ends_at: "18:00:00" }],
    members: [{ count: 7 }],
    ...over,
  });

  it("reads the groups with their active athletes, all of them or one coach's", async () => {
    const all = fakeClient({ data: [row({}), row({ members: [] })] });
    const groups = await listSchedule(all.client);
    expect(groups.map(({ athletes }) => athletes)).toEqual([7, 0]);
    expect(groups[0]).toMatchObject({ levels: [0], recreational: false, hasLevels: true, coachName: "Laura Pérez" });
    expect(all.calls).toContainEqual(["is", "members.to_date", null]);
    expect(all.calls).toContainEqual(["eq", "members.profiles.status", "active"]);
    expect(all.calls).not.toContainEqual(["eq", "coach_id", COACH]);

    const own = fakeClient({ data: [] });
    expect(await listSchedule(own.client, { coachId: COACH })).toEqual([]);
    expect(own.calls).toContainEqual(["eq", "coach_id", COACH]);
  });
});

describe("countGroupAthletes", () => {
  it("counts the active athletes who are in the group today", async () => {
    const { client, calls, from } = fakeClient({ count: 12 });
    expect(await countGroupAthletes(client, ID)).toBe(12);
    expect(from).toHaveBeenCalledWith("athlete_group_memberships");
    expect(calls).toContainEqual(["eq", "group_id", ID]);
    expect(calls).toContainEqual(["is", "to_date", null]);
    expect(calls).toContainEqual(["eq", "profiles.status", "active"]);
  });
});
