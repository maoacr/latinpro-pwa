import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { type AthleteClients, createAthlete } from "./create-athlete";
import { ATHLETE_MESSAGES, type AthleteFormValues } from "./schema";

/*
 * createAthlete with fake Supabase clients: a tiny query builder that records every
 * call and answers from per-table handlers.
 */

type Op = {
  table: string;
  action: "select" | "insert";
  columns?: string;
  options?: { count?: string; head?: boolean };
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
        select(columns: string, options?: Op["options"]) {
          op.columns = columns;
          op.options = options;
          return builder;
        },
        insert(rows: unknown) {
          op.action = "insert";
          op.rows = rows;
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
const NEW_ID = "00000000-0000-4000-8000-0000000000bb";
const DISCIPLINE = "8f1d3c2a-6b4e-4c1d-9a7b-2e5f6a7b8c9d";
const DOC = "1023456789";

function input(overrides: Partial<AthleteFormValues> = {}): AthleteFormValues {
  return {
    firstName: "María",
    secondName: "José",
    firstSurname: "De la Cruz",
    secondSurname: "Peña",
    docType: "TI",
    docNumber: DOC,
    isAdult: false,
    disciplineId: DISCIPLINE,
    modality: "competitive",
    level: "2",
    groupId: "",
    ...overrides,
  };
}

let ops: Op[];
let state: {
  user: { id: string } | null;
  caller: { role: string; status: string } | null;
  takenUsernames: Set<string>;
  duplicateDoc: boolean;
  activeDisciplines: string[];
  profileInsert: Answer[];
  enrollmentInsert: Answer;
  group: { discipline_id: string; levels: number[]; recreational: boolean } | null;
  setGroup: { error: { code?: string; message: string } | null };
  auditInsert: Answer;
  createUser: Array<{ data: { user: { id: string } | null }; error: { code?: string; message: string } | null }>;
  deleteUser: { error: { message: string } | null };
};
let auth: {
  createUser: ReturnType<typeof vi.fn>;
  deleteUser: ReturnType<typeof vi.fn>;
};
let clients: AthleteClients;
let rpc: ReturnType<typeof vi.fn>;

beforeEach(() => {
  ops = [];
  state = {
    user: { id: ADMIN_ID },
    caller: { role: "admin", status: "active" },
    takenUsernames: new Set(),
    duplicateDoc: false,
    activeDisciplines: [DISCIPLINE],
    profileInsert: [{}],
    enrollmentInsert: {},
    group: { discipline_id: DISCIPLINE, levels: [2, 3], recreational: true },
    setGroup: { error: null },
    auditInsert: {},
    createUser: [{ data: { user: { id: NEW_ID } }, error: null }],
    deleteUser: { error: null },
  };
  auth = {
    createUser: vi.fn(async () => state.createUser.shift() ?? { data: { user: { id: NEW_ID } }, error: null }),
    deleteUser: vi.fn(async () => state.deleteUser),
  };
  rpc = vi.fn(async () => state.setGroup);
  const session = {
    rpc,
    auth: { getUser: vi.fn(async () => ({ data: { user: state.user }, error: null })) },
    ...fakeClient(
      { profiles: () => ({ data: state.caller }) },
      ops,
    ),
  };
  const admin = {
    auth: { admin: auth },
    ...fakeClient(
      {
        disciplines: (op) => ({
          data: (op.filters.id as string[]).filter((id) => state.activeDisciplines.includes(id)).map((id) => ({ id })),
        }),
        profiles: (op) => {
          if (op.action === "insert") return state.profileInsert.shift() ?? {};
          if ("username" in op.filters) {
            return { count: state.takenUsernames.has(op.filters.username as string) ? 1 : 0 };
          }
          return { count: state.duplicateDoc ? 1 : 0 };
        },
        enrollments: () => state.enrollmentInsert,
        groups: () => ({ data: state.group }),
        audit_log: () => state.auditInsert,
      },
      ops,
    ),
  };
  clients = { session, admin } as unknown as AthleteClients;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  // The document number (= password) must never reach the logs.
  for (const call of vi.mocked(console.error).mock.calls) {
    expect(JSON.stringify(call)).not.toContain(DOC);
  }
  vi.restoreAllMocks();
});

const inserts = (table: string) => ops.filter((op) => op.table === table && op.action === "insert");

describe("createAthlete with a group (ADR-0037 L59)", () => {
  const GROUP = "5f1d3c2a-6b4e-4c1d-9a7b-2e5f6a7b8c9d";

  it("puts the new athlete in the group with the admin's session and audits it", async () => {
    expect((await createAthlete(input({ groupId: GROUP }), clients)).status).toBe("created");
    expect(rpc).toHaveBeenCalledExactlyOnceWith("set_athlete_group", { p_athlete_id: NEW_ID, p_group_id: GROUP });
    expect(inserts("audit_log")[0].rows).toMatchObject({ details: { group_id: GROUP } });
  });

  it("does not ask for a group", async () => {
    expect((await createAthlete(input(), clients)).status).toBe("created");
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ["of other levels", { discipline_id: DISCIPLINE, levels: [1, 3], recreational: true }],
    ["that does not exist", null],
  ])("refuses a group %s before creating anything", async (_, group) => {
    state.group = group;
    expect(await createAthlete(input({ groupId: GROUP }), clients)).toEqual({
      status: "invalid",
      fieldErrors: { groupId: ATHLETE_MESSAGES.groupMismatch },
    });
    expect(auth.createUser).not.toHaveBeenCalled();
  });

  it("creates nothing when the group cannot be set", async () => {
    state.setGroup = { error: { code: "23514", message: "no match" } };
    expect(await createAthlete(input({ groupId: GROUP }), clients)).toEqual({ status: "error" });
    expect(auth.deleteUser).toHaveBeenCalledExactlyOnceWith(NEW_ID);
  });
});

describe("createAthlete with additional data (ADR-0036)", () => {
  const guardian = { firstName: "Marta", firstSurname: "Ruiz", relationship: "Madre", phone: "310 555 0102", hasSecond: false };

  it("registers it with the admin's session, also without an enrollment", async () => {
    const values = input({ disciplineId: "", modality: "", level: "" });
    const additional = { birthDate: "2014-03-14", phone: "", home: null, guardian, emergency: null };
    expect((await createAthlete(values, clients, additional)).status).toBe("created");
    expect(rpc).toHaveBeenCalledExactlyOnceWith("register_athlete_data", {
      p_athlete_id: NEW_ID,
      p_personal: { birth_date: "2014-03-14", phone: null },
      p_guardians: [
        {
          full_name: "Marta Ruiz",
          first_name: "Marta",
          second_name: null,
          first_surname: "Ruiz",
          second_surname: null,
          relationship: "Madre",
          phone: "3105550102",
        },
      ],
    });
    // Its own rows are audited by the database, without the values.
    expect(JSON.stringify(inserts("audit_log")[0].rows)).not.toContain("Marta");
  });

  it("the guardian of an adult is left out", async () => {
    await createAthlete(input({ isAdult: true }), clients, { birthDate: "1990-01-01", guardian });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("register_athlete_data", expect.objectContaining({ p_guardians: [] }));
  });

  it("checks it before creating anything", async () => {
    const result = await createAthlete(input(), clients, { phone: "123", guardian: { ...guardian, firstName: "" } });
    expect(result).toEqual({
      status: "invalid",
      fieldErrors: {},
      additionalErrors: {
        personal: { phone: "Escribe un celular de 10 dígitos." },
        guardian: { firstName: "Escribe el primer nombre." },
      },
    });
    expect(auth.createUser).not.toHaveBeenCalled();
  });

  it("creates nothing when it cannot be saved, and logs no data", async () => {
    state.setGroup = { error: { code: "23514", message: "violates check: Marta Ruiz" } };
    expect(await createAthlete(input(), clients, { guardian })).toEqual({ status: "error" });
    expect(auth.deleteUser).toHaveBeenCalledExactlyOnceWith(NEW_ID);
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("Marta");
  });
});

describe("createAthlete (S7)", () => {
  it("creates the auth user, profile, enrollment and audit row and returns the username", async () => {
    const result = await createAthlete(input(), clients);

    expect(result).toEqual({ status: "created", username: "mariadelacruzp" });
    expect(auth.createUser).toHaveBeenCalledExactlyOnceWith({
      email: "mariadelacruzp@usuarios.somoslatinpro.com",
      password: DOC,
      email_confirm: true,
      app_metadata: { role: "athlete" },
    });
    expect(inserts("profiles")[0].rows).toEqual({
      id: NEW_ID,
      role: "athlete",
      username: "mariadelacruzp",
      first_name: "María",
      second_name: "José",
      first_surname: "De la Cruz",
      second_surname: "Peña",
      doc_type: "TI",
      doc_number: DOC,
      is_minor: true,
    });
    expect(inserts("enrollments")[0].rows).toEqual([
      { athlete_id: NEW_ID, discipline_id: DISCIPLINE, modality: "competitive", level: 2 },
    ]);
    const audit = inserts("audit_log")[0].rows as Record<string, unknown>;
    expect(audit).toEqual({
      actor_id: ADMIN_ID,
      action: "athlete.created",
      entity: "profiles",
      entity_id: NEW_ID,
      details: {
        username: "mariadelacruzp",
        is_minor: true,
        enrollments: [{ discipline_id: DISCIPLINE, modality: "competitive", level: 2 }],
      },
    });
    expect(JSON.stringify(audit)).not.toContain(DOC);
    expect(auth.deleteUser).not.toHaveBeenCalled();
  });

  it("marks adults with is_minor false and skips enrollments when none is given", async () => {
    const result = await createAthlete(
      input({ isAdult: true, disciplineId: "", modality: "", level: "" }),
      clients,
    );
    expect(result.status).toBe("created");
    expect(inserts("profiles")[0].rows).toMatchObject({ is_minor: false });
    expect(inserts("enrollments")).toHaveLength(0);
    expect(ops.some((op) => op.table === "disciplines")).toBe(false);
  });

  it("follows the ADR-0006 collision rule through profiles", async () => {
    state.takenUsernames = new Set(["mariadelacruzp", "mariadelacruzpe"]);
    const result = await createAthlete(input(), clients);
    expect(result).toEqual({ status: "created", username: "mariadelacruzpen" });
  });

  for (const [label, user, caller] of [
    ["no session", null, null],
    ["a coach", { id: ADMIN_ID }, { role: "coach", status: "active" }],
    ["an inactive admin", { id: ADMIN_ID }, { role: "admin", status: "inactive" }],
    ["no profile", { id: ADMIN_ID }, null],
  ] as const) {
    it(`refuses ${label} without touching the service role`, async () => {
      state.user = user;
      state.caller = caller;
      expect(await createAthlete(input(), clients)).toEqual({ status: "forbidden" });
      expect(auth.createUser).not.toHaveBeenCalled();
      expect(ops.some((op) => op.table !== "profiles" || op.action === "insert")).toBe(false);
    });
  }

  it("returns the field errors of invalid input without creating anything", async () => {
    const result = await createAthlete(input({ firstName: "", level: "" }), clients);
    expect(result).toEqual({
      status: "invalid",
      fieldErrors: {
        firstName: ATHLETE_MESSAGES.firstNameRequired,
        level: ATHLETE_MESSAGES.levelRequired,
      },
    });
    expect(auth.createUser).not.toHaveBeenCalled();
  });

  it("rejects an inactive or unknown discipline", async () => {
    state.activeDisciplines = [];
    expect(await createAthlete(input(), clients)).toEqual({
      status: "invalid",
      fieldErrors: { disciplineId: ATHLETE_MESSAGES.disciplineInactive },
    });
    expect(auth.createUser).not.toHaveBeenCalled();
  });

  it("returns duplicate when the type + number already exists, before creating anything", async () => {
    state.duplicateDoc = true;
    expect(await createAthlete(input(), clients)).toEqual({ status: "duplicate" });
    const check = ops.find((op) => op.table === "profiles" && "doc_number" in op.filters);
    expect(check?.filters).toEqual({ doc_type: "TI", doc_number: DOC });
    expect(auth.createUser).not.toHaveBeenCalled();
  });

  it("returns error when Auth refuses the user (nothing to roll back)", async () => {
    state.createUser = [{ data: { user: null }, error: { message: "boom" } }];
    expect(await createAthlete(input(), clients)).toEqual({ status: "error" });
    expect(auth.deleteUser).not.toHaveBeenCalled();
    expect(inserts("profiles")).toHaveLength(0);
  });

  it("tries the next username when the internal email already exists in Auth", async () => {
    state.createUser = [
      { data: { user: null }, error: { code: "email_exists", message: "already registered" } },
      { data: { user: { id: NEW_ID } }, error: null },
    ];
    const result = await createAthlete(input(), clients);
    expect(result).toEqual({ status: "created", username: "mariadelacruzpe" });
    expect(auth.createUser).toHaveBeenCalledTimes(2);
  });

  it("rolls back the auth user when the profile insert fails", async () => {
    state.profileInsert = [{ error: { code: "XX000", message: "insert failed" } }];
    expect(await createAthlete(input(), clients)).toEqual({ status: "error" });
    expect(auth.deleteUser).toHaveBeenCalledExactlyOnceWith(NEW_ID);
    expect(inserts("enrollments")).toHaveLength(0);
    expect(inserts("audit_log")).toHaveLength(0);
  });

  it("maps a document race at insert time to duplicate, after rolling back", async () => {
    state.profileInsert = [
      {
        error: {
          code: "23505",
          message: 'duplicate key value violates unique constraint "profiles_doc_unique"',
        },
      },
    ];
    expect(await createAthlete(input(), clients)).toEqual({ status: "duplicate" });
    expect(auth.deleteUser).toHaveBeenCalledExactlyOnceWith(NEW_ID);
  });

  it("retries with the next username when another admin took it at insert time", async () => {
    state.profileInsert = [
      {
        error: {
          code: "23505",
          message: 'duplicate key value violates unique constraint "profiles_username_key"',
        },
      },
      {},
    ];
    const result = await createAthlete(input(), clients);
    expect(result).toEqual({ status: "created", username: "mariadelacruzpe" });
    expect(auth.deleteUser).toHaveBeenCalledExactlyOnceWith(NEW_ID);
  });

  it("rolls back when the enrollment insert fails", async () => {
    state.enrollmentInsert = { error: { code: "23514", message: "check violation" } };
    expect(await createAthlete(input(), clients)).toEqual({ status: "error" });
    expect(auth.deleteUser).toHaveBeenCalledExactlyOnceWith(NEW_ID);
    expect(inserts("audit_log")).toHaveLength(0);
  });

  it("rolls back when the audit row cannot be written", async () => {
    state.auditInsert = { error: { code: "42501", message: "denied" } };
    expect(await createAthlete(input(), clients)).toEqual({ status: "error" });
    expect(auth.deleteUser).toHaveBeenCalledExactlyOnceWith(NEW_ID);
  });

  it("still answers error when the rollback itself fails, naming only the user id", async () => {
    state.auditInsert = { error: { message: "denied" } };
    state.deleteUser = { error: { message: "gone" } };
    expect(await createAthlete(input(), clients)).toEqual({ status: "error" });
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).toContain(NEW_ID);
  });

  it("never logs the document number, even when Auth echoes the input", async () => {
    state.createUser = [{ data: { user: null }, error: { message: `bad password ${DOC}` } }];
    expect(await createAthlete(input(), clients)).toEqual({ status: "error" });
    expect(console.error).toHaveBeenCalled();
  });
});
