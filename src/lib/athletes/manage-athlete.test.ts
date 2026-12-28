import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { AthleteClients } from "./create-athlete";
import {
  addEnrollment,
  changeEnrollment,
  inactivateAthlete,
  reactivateAthlete,
  retireAthlete,
  updateAthleteDetails,
} from "./manage-athlete";
import { PROFILE_MESSAGES } from "./profile-schema";
import { ATHLETE_MESSAGES } from "./schema";

/*
 * Admin athlete profile operations (S8) with fake Supabase clients: a small query
 * builder that records every call and answers from per-table handlers.
 */

type Op = {
  table: string;
  action: "select" | "insert" | "update" | "delete";
  columns?: string;
  filters: Record<string, unknown>;
  rows?: unknown;
};

type Answer = { data?: unknown; error?: { code?: string; message: string } | null; count?: number };
type Handler = (op: Op) => Answer;

function fakeClient(handlers: Record<string, Handler>, ops: Op[]) {
  return {
    from(table: string) {
      const op: Op = { table, action: "select", filters: {} };
      const run = () => {
        ops.push(op);
        const handler = handlers[table];
        if (!handler) throw new Error(`unexpected table ${table}`);
        const answer = handler(op);
        return { data: answer.data ?? null, error: answer.error ?? null, count: answer.count ?? null };
      };
      const builder = {
        select(columns: string) {
          op.columns = columns;
          return builder;
        },
        insert(rows: unknown) {
          op.action = "insert";
          op.rows = rows;
          return builder;
        },
        update(rows: unknown) {
          op.action = "update";
          op.rows = rows;
          return builder;
        },
        delete() {
          op.action = "delete";
          return builder;
        },
        eq(column: string, value: unknown) {
          op.filters[column] = value;
          return builder;
        },
        in(column: string, value: unknown) {
          op.filters[column] = value;
          return builder;
        },
        maybeSingle() {
          return Promise.resolve(run());
        },
        single() {
          return Promise.resolve(run());
        },
        then(resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) {
          try {
            return Promise.resolve(run()).then(resolve, reject);
          } catch (error) {
            return Promise.reject(error).then(resolve, reject);
          }
        },
      };
      return builder;
    },
  };
}

const ADMIN_ID = "00000000-0000-4000-8000-0000000000aa";
const ATHLETE_ID = "00000000-0000-4000-8000-0000000000bb";
const ENROLLMENT_ID = "00000000-0000-4000-8000-0000000000cc";
const NEW_ENROLLMENT_ID = "00000000-0000-4000-8000-0000000000dd";
const DISCIPLINE = "8f1d3c2a-6b4e-4c1d-9a7b-2e5f6a7b8c9d";

type Target = {
  id: string;
  role: string;
  status: string;
  status_reason: string | null;
  first_name: string;
  second_name: string | null;
  first_surname: string;
  second_surname: string | null;
  is_minor: boolean;
};

let ops: Op[];
let state: {
  user: { id: string } | null;
  caller: { role: string; status: string } | null;
  target: Target | null;
  enrollment: { id: string; discipline_id: string; modality: string; level: number | null } | null;
  activeDisciplines: string[];
  profileUpdate: Answer[];
  enrollmentInsert: Answer;
  enrollmentUpdate: Answer[];
  auditInsert: Answer;
};
let clients: AthleteClients;

beforeEach(() => {
  ops = [];
  state = {
    user: { id: ADMIN_ID },
    caller: { role: "admin", status: "active" },
    target: {
      id: ATHLETE_ID,
      role: "athlete",
      status: "active",
      status_reason: null,
      first_name: "Sofía",
      second_name: null,
      first_surname: "Ramírez",
      second_surname: "Gómez",
      is_minor: true,
    },
    enrollment: { id: ENROLLMENT_ID, discipline_id: DISCIPLINE, modality: "competitive", level: 2 },
    activeDisciplines: [DISCIPLINE],
    profileUpdate: [],
    enrollmentInsert: { data: { id: NEW_ENROLLMENT_ID } },
    enrollmentUpdate: [],
    auditInsert: {},
  };
  const session = {
    auth: { getUser: vi.fn(async () => ({ data: { user: state.user }, error: null })) },
    ...fakeClient({ profiles: () => ({ data: state.caller }) }, ops),
  };
  const admin = {
    auth: { admin: { createUser: vi.fn(), deleteUser: vi.fn() } },
    ...fakeClient(
      {
        profiles: (op) => {
          if (op.action === "update") return state.profileUpdate.shift() ?? { data: [{ id: ATHLETE_ID }] };
          return { data: state.target };
        },
        disciplines: (op) => ({
          data: (op.filters.id as string[])
            .filter((id) => state.activeDisciplines.includes(id))
            .map((id) => ({ id })),
        }),
        enrollments: (op) => {
          if (op.action === "insert") return state.enrollmentInsert;
          if (op.action === "update") return state.enrollmentUpdate.shift() ?? {};
          if (op.action === "delete") return {};
          return { data: state.enrollment };
        },
        audit_log: () => state.auditInsert,
      },
      ops,
    ),
  };
  clients = { session, admin } as unknown as AthleteClients;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

const writes = (table: string, action: Op["action"]) =>
  ops.filter((op) => op.table === table && op.action === action);

const details = {
  firstName: "Sofía",
  secondName: "Isabel",
  firstSurname: "Ramírez",
  secondSurname: "",
  isAdult: true,
};

describe("access to every profile operation (S8)", () => {
  const operations = {
    updateAthleteDetails: () => updateAthleteDetails(ATHLETE_ID, details, clients),
    addEnrollment: () =>
      addEnrollment(ATHLETE_ID, { disciplineId: DISCIPLINE, modality: "recreational", level: "" }, clients),
    changeEnrollment: () =>
      changeEnrollment(ATHLETE_ID, ENROLLMENT_ID, { modality: "competitive", level: "3" }, clients),
    inactivateAthlete: () => inactivateAthlete(ATHLETE_ID, { reason: "Lesión" }, clients),
    retireAthlete: () =>
      retireAthlete(ATHLETE_ID, { reason: "Se mudó", confirmation: "RETIRAR" }, clients),
    reactivateAthlete: () => reactivateAthlete(ATHLETE_ID, clients),
  };

  for (const [name, run] of Object.entries(operations)) {
    for (const [label, user, caller] of [
      ["no session", null, null],
      ["a coach", { id: ADMIN_ID }, { role: "coach", status: "active" }],
      ["an inactive admin", { id: ADMIN_ID }, { role: "admin", status: "inactive" }],
    ] as const) {
      it(`${name} refuses ${label} without writing`, async () => {
        state.user = user;
        state.caller = caller;
        if (name === "reactivateAthlete" && state.target) state.target.status = "inactive";
        expect(await run()).toEqual({ status: "forbidden" });
        expect(ops.filter((op) => op.action !== "select")).toEqual([]);
      });
    }

    it(`${name} refuses the admin's own row`, async () => {
      state.user = { id: ATHLETE_ID };
      expect(await run()).toEqual({ status: "forbidden" });
      expect(ops.filter((op) => op.action !== "select")).toEqual([]);
    });

    it(`${name} answers not-found for a non-athlete or unknown profile`, async () => {
      state.target = state.target && { ...state.target, role: "coach" };
      expect(await run()).toEqual({ status: "not-found" });
      state.target = null;
      expect(await run()).toEqual({ status: "not-found" });
      expect(ops.filter((op) => op.action !== "select")).toEqual([]);
    });
  }

  it("answers not-found for an id that is not a UUID without querying it", async () => {
    expect(await updateAthleteDetails("abc", details, clients)).toEqual({ status: "not-found" });
    expect(ops.filter((op) => op.table === "profiles" && op.filters.id === "abc")).toEqual([]);
  });
});

describe("updateAthleteDetails", () => {
  it("updates names and is_minor only, and audits old and new values", async () => {
    expect(await updateAthleteDetails(ATHLETE_ID, details, clients)).toEqual({ status: "saved" });
    const [update] = writes("profiles", "update");
    expect(update.rows).toEqual({
      first_name: "Sofía",
      second_name: "Isabel",
      first_surname: "Ramírez",
      second_surname: null,
      is_minor: false,
    });
    expect(update.filters).toMatchObject({ id: ATHLETE_ID, role: "athlete" });
    expect(writes("audit_log", "insert")[0].rows).toEqual({
      actor_id: ADMIN_ID,
      action: "athlete.updated",
      entity: "profiles",
      entity_id: ATHLETE_ID,
      details: {
        old: {
          first_name: "Sofía",
          second_name: null,
          first_surname: "Ramírez",
          second_surname: "Gómez",
          is_minor: true,
        },
        new: {
          first_name: "Sofía",
          second_name: "Isabel",
          first_surname: "Ramírez",
          second_surname: null,
          is_minor: false,
        },
      },
    });
  });

  it("returns the field errors without writing", async () => {
    expect(await updateAthleteDetails(ATHLETE_ID, { ...details, firstName: "" }, clients)).toEqual({
      status: "invalid",
      fieldErrors: { firstName: ATHLETE_MESSAGES.firstNameRequired },
    });
    expect(ops.filter((op) => op.action !== "select")).toEqual([]);
  });

  it("restores the previous values when the audit row cannot be written", async () => {
    state.auditInsert = { error: { message: "denied" } };
    expect(await updateAthleteDetails(ATHLETE_ID, details, clients)).toEqual({ status: "error" });
    const updates = writes("profiles", "update");
    expect(updates).toHaveLength(2);
    expect(updates[1].rows).toEqual({
      first_name: "Sofía",
      second_name: null,
      first_surname: "Ramírez",
      second_surname: "Gómez",
      is_minor: true,
    });
  });

  it("answers error when the update fails, without an audit row", async () => {
    state.profileUpdate = [{ error: { message: "boom" } }];
    expect(await updateAthleteDetails(ATHLETE_ID, details, clients)).toEqual({ status: "error" });
    expect(writes("audit_log", "insert")).toEqual([]);
  });
});

describe("addEnrollment (one per discipline + modality)", () => {
  it("inserts the second modality and audits it", async () => {
    const result = await addEnrollment(
      ATHLETE_ID,
      { disciplineId: DISCIPLINE, modality: "recreational", level: "4" },
      clients,
    );
    expect(result).toEqual({ status: "saved" });
    expect(writes("enrollments", "insert")[0].rows).toEqual({
      athlete_id: ATHLETE_ID,
      discipline_id: DISCIPLINE,
      modality: "recreational",
      level: null,
    });
    expect(writes("audit_log", "insert")[0].rows).toEqual({
      actor_id: ADMIN_ID,
      action: "athlete.enrollment_added",
      entity: "profiles",
      entity_id: ATHLETE_ID,
      details: {
        enrollment_id: NEW_ENROLLMENT_ID,
        discipline_id: DISCIPLINE,
        modality: "recreational",
        level: null,
      },
    });
  });

  it("maps the unique violation to duplicate", async () => {
    state.enrollmentInsert = {
      error: { code: "23505", message: 'duplicate key value violates unique constraint "enrollments_unique"' },
    };
    expect(
      await addEnrollment(ATHLETE_ID, { disciplineId: DISCIPLINE, modality: "competitive", level: "1" }, clients),
    ).toEqual({ status: "duplicate" });
    expect(writes("audit_log", "insert")).toEqual([]);
  });

  it("rejects an inactive discipline and invalid levels without writing", async () => {
    state.activeDisciplines = [];
    expect(
      await addEnrollment(ATHLETE_ID, { disciplineId: DISCIPLINE, modality: "recreational", level: "" }, clients),
    ).toEqual({ status: "invalid", fieldErrors: { disciplineId: ATHLETE_MESSAGES.disciplineInactive } });
    expect(
      await addEnrollment(ATHLETE_ID, { disciplineId: DISCIPLINE, modality: "competitive", level: "" }, clients),
    ).toEqual({ status: "invalid", fieldErrors: { level: ATHLETE_MESSAGES.levelRequired } });
    expect(ops.filter((op) => op.action !== "select")).toEqual([]);
  });

  it("removes the enrollment when the audit row cannot be written", async () => {
    state.auditInsert = { error: { message: "denied" } };
    expect(
      await addEnrollment(ATHLETE_ID, { disciplineId: DISCIPLINE, modality: "recreational", level: "" }, clients),
    ).toEqual({ status: "error" });
    expect(writes("enrollments", "delete")[0].filters).toEqual({ id: NEW_ENROLLMENT_ID });
  });
});

describe("changeEnrollment (level / modality)", () => {
  it("changes the level and audits old and new", async () => {
    expect(
      await changeEnrollment(ATHLETE_ID, ENROLLMENT_ID, { modality: "competitive", level: "3" }, clients),
    ).toEqual({ status: "saved" });
    const [update] = writes("enrollments", "update");
    expect(update.rows).toEqual({ modality: "competitive", level: 3 });
    expect(update.filters).toEqual({ id: ENROLLMENT_ID, athlete_id: ATHLETE_ID });
    expect(writes("audit_log", "insert")[0].rows).toEqual({
      actor_id: ADMIN_ID,
      action: "athlete.enrollment_changed",
      entity: "profiles",
      entity_id: ATHLETE_ID,
      details: {
        enrollment_id: ENROLLMENT_ID,
        discipline_id: DISCIPLINE,
        old: { modality: "competitive", level: 2 },
        new: { modality: "competitive", level: 3 },
      },
    });
  });

  it("does nothing when the values did not change", async () => {
    expect(
      await changeEnrollment(ATHLETE_ID, ENROLLMENT_ID, { modality: "competitive", level: "2" }, clients),
    ).toEqual({ status: "saved" });
    expect(ops.filter((op) => op.action !== "select")).toEqual([]);
  });

  it("answers not-found for an enrollment of another athlete", async () => {
    state.enrollment = null;
    expect(
      await changeEnrollment(ATHLETE_ID, ENROLLMENT_ID, { modality: "recreational", level: "" }, clients),
    ).toEqual({ status: "not-found" });
    const lookup = ops.find((op) => op.table === "enrollments" && op.action === "select");
    expect(lookup?.filters).toEqual({ id: ENROLLMENT_ID, athlete_id: ATHLETE_ID });
  });

  it("maps a modality the athlete already holds to duplicate", async () => {
    state.enrollmentUpdate = [{ error: { code: "23505", message: 'violates unique constraint "enrollments_unique"' } }];
    expect(
      await changeEnrollment(ATHLETE_ID, ENROLLMENT_ID, { modality: "recreational", level: "" }, clients),
    ).toEqual({ status: "duplicate" });
  });

  it("restores the enrollment when the audit row cannot be written", async () => {
    state.auditInsert = { error: { message: "denied" } };
    expect(
      await changeEnrollment(ATHLETE_ID, ENROLLMENT_ID, { modality: "recreational", level: "" }, clients),
    ).toEqual({ status: "error" });
    expect(writes("enrollments", "update")[1].rows).toEqual({ modality: "competitive", level: 2 });
  });
});

describe("status changes (ADR-0036)", () => {
  it("passes an active athlete to Inactiva with the reason and audits it", async () => {
    expect(await inactivateAthlete(ATHLETE_ID, { reason: " Lesión " }, clients)).toEqual({
      status: "saved",
    });
    const [update] = writes("profiles", "update");
    expect(update.rows).toEqual({ status: "inactive", status_reason: "Lesión" });
    expect(update.filters).toMatchObject({ id: ATHLETE_ID, status: "active" });
    expect(writes("audit_log", "insert")[0].rows).toMatchObject({
      action: "athlete.inactivated",
      entity_id: ATHLETE_ID,
      details: { previous_status: "active", reason: "Lesión" },
    });
  });

  it("requires the reason to pass to Inactiva", async () => {
    expect(await inactivateAthlete(ATHLETE_ID, { reason: "" }, clients)).toEqual({
      status: "invalid",
      fieldErrors: { reason: PROFILE_MESSAGES.reasonRequired },
    });
    expect(ops.filter((op) => op.action !== "select")).toEqual([]);
  });

  it("only an active athlete can pass to Inactiva", async () => {
    state.target = state.target && { ...state.target, status: "retired" };
    expect(await inactivateAthlete(ATHLETE_ID, { reason: "x" }, clients)).toEqual({ status: "conflict" });
    expect(ops.filter((op) => op.action !== "select")).toEqual([]);
  });

  it("answers conflict when the status changed in between (0 rows updated)", async () => {
    state.profileUpdate = [{ data: [] }];
    expect(await inactivateAthlete(ATHLETE_ID, { reason: "x" }, clients)).toEqual({ status: "conflict" });
    expect(writes("audit_log", "insert")).toEqual([]);
  });

  it("retires with reason and typed confirmation, from active or inactive", async () => {
    state.target = state.target && { ...state.target, status: "inactive", status_reason: "Lesión" };
    expect(
      await retireAthlete(ATHLETE_ID, { reason: "Se mudó", confirmation: "RETIRAR" }, clients),
    ).toEqual({ status: "saved" });
    const [update] = writes("profiles", "update");
    expect(update.rows).toEqual({ status: "retired", status_reason: "Se mudó" });
    expect(update.filters).toMatchObject({ id: ATHLETE_ID, status: "inactive" });
    expect(writes("audit_log", "insert")[0].rows).toMatchObject({
      action: "athlete.retired",
      details: { previous_status: "inactive", reason: "Se mudó" },
    });
  });

  it("refuses to retire without the typed confirmation, or twice", async () => {
    expect(await retireAthlete(ATHLETE_ID, { reason: "Se mudó", confirmation: "" }, clients)).toEqual({
      status: "invalid",
      fieldErrors: { confirmation: PROFILE_MESSAGES.confirmationRequired },
    });
    state.target = state.target && { ...state.target, status: "retired" };
    expect(
      await retireAthlete(ATHLETE_ID, { reason: "x", confirmation: "RETIRAR" }, clients),
    ).toEqual({ status: "conflict" });
    expect(ops.filter((op) => op.action !== "select")).toEqual([]);
  });

  it("reactivates, clears the reason and audits the previous state", async () => {
    state.target = state.target && { ...state.target, status: "retired", status_reason: "Se mudó" };
    expect(await reactivateAthlete(ATHLETE_ID, clients)).toEqual({ status: "saved" });
    const [update] = writes("profiles", "update");
    expect(update.rows).toEqual({ status: "active", status_reason: null });
    expect(update.filters).toMatchObject({ id: ATHLETE_ID, status: "retired" });
    expect(writes("audit_log", "insert")[0].rows).toMatchObject({
      action: "athlete.reactivated",
      details: { previous_status: "retired", previous_reason: "Se mudó" },
    });
  });

  it("an active athlete cannot be reactivated", async () => {
    expect(await reactivateAthlete(ATHLETE_ID, clients)).toEqual({ status: "conflict" });
    expect(ops.filter((op) => op.action !== "select")).toEqual([]);
  });

  it("restores the previous status when the audit row cannot be written", async () => {
    state.auditInsert = { error: { message: "denied" } };
    expect(await inactivateAthlete(ATHLETE_ID, { reason: "x" }, clients)).toEqual({ status: "error" });
    const updates = writes("profiles", "update");
    expect(updates[1].rows).toEqual({ status: "active", status_reason: null });
  });
});
