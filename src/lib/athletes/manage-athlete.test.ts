import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { AthleteClients } from "./create-athlete";
import {
  addEnrollment,
  cancelScheduledLevelChange,
  changeEnrollment,
  inactivateAthlete,
  reactivateAthlete,
  retireAthlete,
  setAthleteGroup,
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

const files = { list: vi.fn(), remove: vi.fn() };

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
const HISTORY_ID = "00000000-0000-4000-8000-0000000000ee";

type Target = {
  id: string;
  role: string;
  status: string;
  status_reason: string | null;
  status_reason_kind: string | null;
  first_name: string;
  second_name: string | null;
  first_surname: string;
  second_surname: string | null;
  is_minor: boolean;
  created_at?: string;
};

let ops: Op[];
let rpc: ReturnType<typeof vi.fn>;
let state: {
  user: { id: string } | null;
  caller: { role: string; status: string } | null;
  target: Target | null;
  enrollment: { id: string; discipline_id: string; modality: string; level: number | null } | null;
  siblings: Array<{ id: string }>;
  history: Array<Record<string, unknown>>;
  historyInsert: Answer;
  activeDisciplines: string[];
  profileUpdate: Answer[];
  enrollmentInsert: Answer;
  enrollmentUpdate: Answer[];
  auditInsert: Answer;
  rpcAnswer: Answer;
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
      status_reason_kind: null,
      first_name: "Sofía",
      second_name: null,
      first_surname: "Ramírez",
      second_surname: "Gómez",
      is_minor: true,
    },
    enrollment: { id: ENROLLMENT_ID, discipline_id: DISCIPLINE, modality: "competitive", level: 2 },
    siblings: [],
    history: [
      {
        id: "h-initial",
        modality: "competitive",
        level: 2,
        effective_from: "2020-01-01",
        created_at: "2020-01-01T00:00:00Z",
      },
    ],
    historyInsert: { data: { id: HISTORY_ID } },
    activeDisciplines: [DISCIPLINE],
    profileUpdate: [],
    enrollmentInsert: { data: { id: NEW_ENROLLMENT_ID } },
    enrollmentUpdate: [],
    auditInsert: {},
    rpcAnswer: {},
  };
  files.remove.mockReset().mockResolvedValue({ error: null });
  files.list.mockReset().mockImplementation(async (bucket: string) => ({
    data: bucket === "documents" ? [{ name: "certificado.pdf" }] : [],
    error: null,
  }));
  rpc = vi.fn(async () => ({ data: null, error: state.rpcAnswer.error ?? null }));
  const session = {
    auth: { getUser: vi.fn(async () => ({ data: { user: state.user }, error: null })) },
    rpc,
    ...fakeClient({ profiles: () => ({ data: state.caller }) }, ops),
  };
  const admin = {
    auth: { admin: { createUser: vi.fn(), deleteUser: vi.fn() } },
    storage: { from: (bucket: string) => ({ list: vi.fn(async () => files.list(bucket)), remove: files.remove }) },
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
          return op.filters.id ? { data: state.enrollment } : { data: state.siblings };
        },
        enrollment_level_history: (op) => {
          if (op.action === "insert") return state.historyInsert;
          if (op.action === "delete") return {};
          return { data: state.history };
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
      changeEnrollment(
        ATHLETE_ID,
        ENROLLMENT_ID,
        { modality: "competitive", level: "3", effectiveFrom: "2020-02-01" },
        clients,
      ),
    inactivateAthlete: () =>
      inactivateAthlete(ATHLETE_ID, { reasonKind: "injury", reasonText: "" }, clients),
    retireAthlete: () =>
      retireAthlete(
        ATHLETE_ID,
        { reasonKind: "other", reasonText: "Se mudó", confirmation: "RETIRAR" },
        clients,
      ),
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

describe("changeEnrollment (S10: level history with 'Aplica desde')", () => {
  const change = (values: Record<string, string>) =>
    changeEnrollment(ATHLETE_ID, ENROLLMENT_ID, { effectiveFrom: "2020-02-01", ...values }, clients);

  it("records a backdated entry with the admin, never updating the enrollment directly", async () => {
    expect(await change({ modality: "competitive", level: "3" })).toEqual({ status: "saved" });
    expect(writes("enrollments", "update")).toEqual([]);
    expect(writes("enrollment_level_history", "insert")[0].rows).toEqual({
      enrollment_id: ENROLLMENT_ID,
      modality: "competitive",
      level: 3,
      effective_from: "2020-02-01",
      created_by: ADMIN_ID,
    });
    expect(writes("audit_log", "insert")[0].rows).toEqual({
      actor_id: ADMIN_ID,
      action: "athlete.enrollment_changed",
      entity: "profiles",
      entity_id: ATHLETE_ID,
      details: {
        enrollment_id: ENROLLMENT_ID,
        discipline_id: DISCIPLINE,
        history_id: HISTORY_ID,
        effective_from: "2020-02-01",
        old: { modality: "competitive", level: 2 },
        new: { modality: "competitive", level: 3 },
      },
    });
  });

  it("schedules a future entry the same way", async () => {
    expect(await change({ modality: "competitive", level: "5", effectiveFrom: "2999-03-01" })).toEqual({
      status: "saved",
    });
    expect(writes("enrollment_level_history", "insert")[0].rows).toMatchObject({
      level: 5,
      effective_from: "2999-03-01",
    });
  });

  it("compares with the current entry of the history, not a scheduled one", async () => {
    state.history = [
      ...state.history,
      { id: "h-future", modality: "competitive", level: 4, effective_from: "2999-01-01", created_at: "2026-01-01T00:00:00Z" },
    ];
    // Same as the current level (2): nothing to record.
    expect(await change({ modality: "competitive", level: "2" })).toEqual({ status: "saved" });
    expect(ops.filter((op) => op.action !== "select")).toEqual([]);
  });

  it("requires the 'Aplica desde' date without writing", async () => {
    expect(await change({ modality: "competitive", level: "3", effectiveFrom: "" })).toEqual({
      status: "invalid",
      fieldErrors: { effectiveFrom: PROFILE_MESSAGES.effectiveFromRequired },
    });
    expect(ops.filter((op) => op.action !== "select")).toEqual([]);
  });

  it("answers not-found for an enrollment of another athlete", async () => {
    state.enrollment = null;
    expect(await change({ modality: "recreational", level: "" })).toEqual({ status: "not-found" });
    const lookup = ops.find((op) => op.table === "enrollments" && op.action === "select");
    expect(lookup?.filters).toEqual({ id: ENROLLMENT_ID, athlete_id: ATHLETE_ID });
    expect(ops.filter((op) => op.action !== "select")).toEqual([]);
  });

  it("maps a modality the athlete already holds in the discipline to duplicate, also for a future date", async () => {
    state.siblings = [{ id: ENROLLMENT_ID }, { id: NEW_ENROLLMENT_ID }];
    expect(await change({ modality: "recreational", level: "", effectiveFrom: "2999-01-01" })).toEqual({
      status: "duplicate",
    });
    const siblings = ops.find((op) => op.table === "enrollments" && op.action === "select" && !op.filters.id);
    expect(siblings?.filters).toEqual({ athlete_id: ATHLETE_ID, discipline_id: DISCIPLINE, modality: "recreational" });
    expect(ops.filter((op) => op.action !== "select")).toEqual([]);
  });

  it("maps the database unique violation to duplicate", async () => {
    state.historyInsert = {
      error: { code: "23505", message: 'violates unique constraint "enrollments_unique"' },
    };
    expect(await change({ modality: "recreational", level: "" })).toEqual({ status: "duplicate" });
    expect(writes("audit_log", "insert")).toEqual([]);
  });

  it("removes the entry when the audit row cannot be written", async () => {
    state.auditInsert = { error: { message: "denied" } };
    expect(await change({ modality: "recreational", level: "" })).toEqual({ status: "error" });
    expect(writes("enrollment_level_history", "delete")[0].filters).toEqual({ id: HISTORY_ID });
  });

  it("rejects an 'Aplica desde' before the registration date without writing (S11)", async () => {
    state.target = { ...state.target!, created_at: "2020-01-15T15:00:00+00:00" };
    expect(await change({ modality: "competitive", level: "3", effectiveFrom: "2020-01-14" })).toEqual({
      status: "invalid",
      fieldErrors: { effectiveFrom: "La fecha no puede ser anterior al alta de la deportista: 15 de enero de 2020." },
    });
    expect(ops.filter((op) => op.action !== "select")).toEqual([]);
    // The registration day itself is allowed.
    expect(await change({ modality: "competitive", level: "3", effectiveFrom: "2020-01-15" })).toEqual({
      status: "saved",
    });
  });

  it("maps the database registration-date rule to the same field error (S11)", async () => {
    state.target = { ...state.target!, created_at: "2020-01-15T15:00:00+00:00" };
    state.historyInsert = {
      error: {
        code: "23514",
        message: "enrollment_level_history: effective_from 2020-01-10 cannot be earlier than the athlete registration date 2020-01-15",
      },
    };
    expect(await change({ modality: "competitive", level: "3", effectiveFrom: "2020-02-01" })).toEqual({
      status: "invalid",
      fieldErrors: { effectiveFrom: "La fecha no puede ser anterior al alta de la deportista: 15 de enero de 2020." },
    });
    expect(writes("audit_log", "insert")).toEqual([]);
  });
});

describe("cancelScheduledLevelChange (S11: only 'Programado' entries, admin session)", () => {
  const ENTRY_ID = "00000000-0000-4000-8000-0000000000ef";
  const cancel = (entryId = ENTRY_ID) => cancelScheduledLevelChange(ATHLETE_ID, entryId, clients);

  it("cancels a scheduled entry of the athlete through the admin's session", async () => {
    // The lookup answers a single row.
    state.history = { id: ENTRY_ID, effective_from: "2999-03-01" } as unknown as typeof state.history;
    expect(await cancel()).toEqual({ status: "saved" });
    expect(rpc).toHaveBeenCalledWith("cancel_scheduled_level_change", { p_entry_id: ENTRY_ID });
    const lookup = ops.find((op) => op.table === "enrollment_level_history");
    expect(lookup?.filters).toEqual({ id: ENTRY_ID, "enrollments.athlete_id": ATHLETE_ID });
    // The database function deletes and audits; nothing is written with the service role.
    expect(ops.filter((op) => op.action !== "select")).toEqual([]);
  });

  it("answers conflict for an entry that is no longer scheduled, without cancelling", async () => {
    state.history = { id: ENTRY_ID, effective_from: "2020-01-15" } as unknown as typeof state.history;
    expect(await cancel()).toEqual({ status: "conflict" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("answers not-found for an unknown entry or one of another athlete", async () => {
    state.history = null as unknown as typeof state.history;
    expect(await cancel()).toEqual({ status: "not-found" });
    expect(await cancel("nada")).toEqual({ status: "not-found" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses a caller who is not an active admin without cancelling", async () => {
    state.caller = { role: "coach", status: "active" };
    expect(await cancel()).toEqual({ status: "forbidden" });
    expect(rpc).not.toHaveBeenCalled();
  });

  for (const [code, status] of [
    ["42501", "forbidden"],
    ["P0002", "not-found"],
    ["23514", "conflict"],
    ["XX000", "error"],
  ] as const) {
    it(`maps the database error ${code} to ${status}`, async () => {
      state.history = { id: ENTRY_ID, effective_from: "2999-03-01" } as unknown as typeof state.history;
      state.rpcAnswer = { error: { code, message: "denied" } };
      expect(await cancel()).toEqual({ status });
    });
  }
});

describe("status changes (S10, ADR-0036: listed reasons, 'Otro' with text)", () => {
  const LISTED = ["injury", "city_change", "economic", "academy_change"] as const;

  for (const reasonKind of LISTED) {
    it(`passes an active athlete to Inactiva with the reason ${reasonKind}`, async () => {
      expect(await inactivateAthlete(ATHLETE_ID, { reasonKind, reasonText: "" }, clients)).toEqual({
        status: "saved",
      });
      const [update] = writes("profiles", "update");
      expect(update.rows).toEqual({ status: "inactive", status_reason_kind: reasonKind, status_reason: null });
      expect(update.filters).toMatchObject({ id: ATHLETE_ID, status: "active" });
      expect(writes("audit_log", "insert")[0].rows).toMatchObject({
        action: "athlete.inactivated",
        entity_id: ATHLETE_ID,
        details: { previous_status: "active", reason_kind: reasonKind, reason: null },
      });
    });
  }

  it("stores the free text of 'Otro'", async () => {
    expect(
      await inactivateAthlete(ATHLETE_ID, { reasonKind: "other", reasonText: " Pausa por viaje " }, clients),
    ).toEqual({ status: "saved" });
    expect(writes("profiles", "update")[0].rows).toEqual({
      status: "inactive",
      status_reason_kind: "other",
      status_reason: "Pausa por viaje",
    });
  });

  it("requires the reason, and the text of 'Otro', without writing", async () => {
    expect(await inactivateAthlete(ATHLETE_ID, { reasonKind: "", reasonText: "" }, clients)).toEqual({
      status: "invalid",
      fieldErrors: { reasonKind: PROFILE_MESSAGES.reasonKindRequired },
    });
    expect(await inactivateAthlete(ATHLETE_ID, { reasonKind: "other", reasonText: "" }, clients)).toEqual({
      status: "invalid",
      fieldErrors: { reasonText: PROFILE_MESSAGES.reasonRequired },
    });
    expect(ops.filter((op) => op.action !== "select")).toEqual([]);
  });

  it("only an active athlete can pass to Inactiva", async () => {
    state.target = state.target && { ...state.target, status: "retired" };
    expect(await inactivateAthlete(ATHLETE_ID, { reasonKind: "injury", reasonText: "" }, clients)).toEqual({
      status: "conflict",
    });
    expect(ops.filter((op) => op.action !== "select")).toEqual([]);
  });

  it("answers conflict when the status changed in between (0 rows updated)", async () => {
    state.profileUpdate = [{ data: [] }];
    expect(await inactivateAthlete(ATHLETE_ID, { reasonKind: "injury", reasonText: "" }, clients)).toEqual({
      status: "conflict",
    });
    expect(writes("audit_log", "insert")).toEqual([]);
  });

  it("retires with reason and typed confirmation, from active or inactive", async () => {
    state.target = state.target && {
      ...state.target,
      status: "inactive",
      status_reason_kind: "injury",
      status_reason: null,
    };
    expect(
      await retireAthlete(ATHLETE_ID, { reasonKind: "city_change", reasonText: "", confirmation: "RETIRAR" }, clients),
    ).toEqual({ status: "saved" });
    const [update] = writes("profiles", "update");
    expect(update.rows).toEqual({ status: "retired", status_reason_kind: "city_change", status_reason: null });
    expect(update.filters).toMatchObject({ id: ATHLETE_ID, status: "inactive" });
    expect(writes("audit_log", "insert")[0].rows).toMatchObject({
      action: "athlete.retired",
      details: { previous_status: "inactive", reason_kind: "city_change", reason: null },
    });
  });

  it("deletes her files when she is retired, and only then (ADR-0014)", async () => {
    await inactivateAthlete(ATHLETE_ID, { reasonKind: "injury", reasonText: "" }, clients);
    expect(files.remove).not.toHaveBeenCalled();
    await retireAthlete(ATHLETE_ID, { reasonKind: "injury", reasonText: "", confirmation: "RETIRAR" }, clients);
    expect(files.remove).toHaveBeenCalledExactlyOnceWith([`${ATHLETE_ID}/certificado.pdf`]);
  });

  it("stays retired when Storage does not answer: the hourly job deletes the files", async () => {
    files.list.mockRejectedValue(new Error("network"));
    expect(
      await retireAthlete(ATHLETE_ID, { reasonKind: "injury", reasonText: "", confirmation: "RETIRAR" }, clients),
    ).toEqual({ status: "saved" });
    expect(writes("profiles", "update")).toHaveLength(1);
  });

  it("refuses to retire without the typed confirmation, or twice", async () => {
    expect(
      await retireAthlete(ATHLETE_ID, { reasonKind: "economic", reasonText: "", confirmation: "" }, clients),
    ).toEqual({
      status: "invalid",
      fieldErrors: { confirmation: PROFILE_MESSAGES.confirmationRequired },
    });
    state.target = state.target && { ...state.target, status: "retired" };
    expect(
      await retireAthlete(ATHLETE_ID, { reasonKind: "economic", reasonText: "", confirmation: "RETIRAR" }, clients),
    ).toEqual({ status: "conflict" });
    expect(ops.filter((op) => op.action !== "select")).toEqual([]);
  });

  it("reactivates, clears the reason and audits the previous one", async () => {
    state.target = state.target && {
      ...state.target,
      status: "retired",
      status_reason_kind: "other",
      status_reason: "Se mudó",
    };
    expect(await reactivateAthlete(ATHLETE_ID, clients)).toEqual({ status: "saved" });
    const [update] = writes("profiles", "update");
    expect(update.rows).toEqual({ status: "active", status_reason_kind: null, status_reason: null });
    expect(update.filters).toMatchObject({ id: ATHLETE_ID, status: "retired" });
    expect(writes("audit_log", "insert")[0].rows).toMatchObject({
      action: "athlete.reactivated",
      details: { previous_status: "retired", previous_reason_kind: "other", previous_reason: "Se mudó" },
    });
  });

  it("an active athlete cannot be reactivated", async () => {
    expect(await reactivateAthlete(ATHLETE_ID, clients)).toEqual({ status: "conflict" });
    expect(ops.filter((op) => op.action !== "select")).toEqual([]);
  });

  it("restores the previous status when the audit row cannot be written", async () => {
    state.auditInsert = { error: { message: "denied" } };
    expect(await inactivateAthlete(ATHLETE_ID, { reasonKind: "injury", reasonText: "" }, clients)).toEqual({
      status: "error",
    });
    const updates = writes("profiles", "update");
    expect(updates[1].rows).toEqual({ status: "active", status_reason_kind: null, status_reason: null });
  });
});

describe("setAthleteGroup (ADR-0037 L59, admin session)", () => {
  const GROUP_ID = "00000000-0000-4000-8000-0000000000f1";
  const save = (groupId = GROUP_ID) => setAthleteGroup(ATHLETE_ID, { groupId }, clients);

  it("sets the group through the admin's session, which audits it", async () => {
    expect(await save()).toEqual({ status: "saved" });
    expect(rpc).toHaveBeenCalledWith("set_athlete_group", { p_athlete_id: ATHLETE_ID, p_group_id: GROUP_ID });
    expect(ops.filter((op) => op.action !== "select")).toEqual([]);
  });

  it("asks for a group", async () => {
    expect(await save("")).toEqual({ status: "invalid", fieldErrors: { groupId: ATHLETE_MESSAGES.groupRequired } });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ["P0002", { status: "invalid", fieldErrors: { groupId: ATHLETE_MESSAGES.groupMismatch } }],
    ["23514", { status: "invalid", fieldErrors: { groupId: ATHLETE_MESSAGES.groupMismatch } }],
    ["42501", { status: "forbidden" }],
    ["XX000", { status: "error" }],
  ])("maps the database error %s", async (code, expected) => {
    rpc.mockResolvedValueOnce({ data: null, error: { code, message: "x" } });
    expect(await save()).toEqual(expected);
  });
});
