import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  callerIsActiveAdmin: vi.fn(),
  disciplinesAreActive: vi.fn(),
}));

vi.mock("@/lib/athletes/create-athlete", () => ({
  callerIsActiveAdmin: mocks.callerIsActiveAdmin,
  disciplinesAreActive: mocks.disciplinesAreActive,
}));

import { savePackage } from "./packages";
import type { PackageInput } from "./packages-schema";

/*
 * savePackage with a fake Supabase client: a tiny builder that records the call and
 * answers with what the test set up.
 */

const DISCIPLINE = "7f9d9b1e-0000-4000-8000-000000000001";
const PACKAGE_ID = "7f9d9b1e-0000-4000-8000-0000000000a1";

type Call = { action: "insert" | "update"; rows?: unknown; filters: Record<string, unknown> };
type Answer = { data?: unknown; error?: { code?: string; message: string; constraint?: string } };

function fakeClient(answer: Answer, calls: Call[]) {
  return {
    from(table: string) {
      if (table !== "packages") throw new Error(`unexpected table ${table}`);
      const call: Call = { action: "insert", filters: {} };
      const builder = {
        insert(rows: unknown) {
          call.action = "insert";
          call.rows = rows;
          return builder;
        },
        update(rows: unknown) {
          call.action = "update";
          call.rows = rows;
          return builder;
        },
        eq(column: string, value: unknown) {
          call.filters[column] = value;
          return builder;
        },
        select() {
          return builder;
        },
        maybeSingle() {
          calls.push(call);
          return Promise.resolve({ data: answer.data ?? null, error: answer.error ?? null });
        },
      };
      return builder;
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any;
}

function input(overrides: Partial<PackageInput> = {}): PackageInput {
  return {
    name: "Paquete de 8 clases",
    disciplineId: DISCIPLINE,
    modality: "competitive",
    level: 2,
    classesPerMonth: 8,
    priceCop: 180000,
    active: true,
    ...overrides,
  };
}

const duplicate = {
  error: {
    code: "23505",
    constraint: "packages_active_catalog_unique",
    message: 'duplicate key value violates unique constraint "packages_active_catalog_unique"',
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.callerIsActiveAdmin.mockResolvedValue("00000000-0000-4000-8000-00000000000a");
  mocks.disciplinesAreActive.mockResolvedValue(true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("savePackage (S12)", () => {
  it("creates a package with the stored shape and reports its id", async () => {
    const calls: Call[] = [];
    const client = fakeClient({ data: { id: PACKAGE_ID } }, calls);

    await expect(savePackage(client, { input: input() })).resolves.toEqual({
      status: "saved",
      id: PACKAGE_ID,
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].action).toBe("insert");
    expect(calls[0].rows).toEqual({
      discipline_id: DISCIPLINE,
      modality: "competitive",
      level: 2,
      name: "Paquete de 8 clases",
      classes_per_month: 8,
      price_cop: 180000,
      active: true,
    });
  });

  it("updates the given package instead of creating a second one", async () => {
    const calls: Call[] = [];
    const client = fakeClient({ data: { id: PACKAGE_ID } }, calls);

    await expect(savePackage(client, { id: PACKAGE_ID, input: input({ priceCop: 200000 }) })).resolves.toEqual(
      { status: "saved", id: PACKAGE_ID },
    );
    expect(calls[0].action).toBe("update");
    expect(calls[0].filters).toEqual({ id: PACKAGE_ID });
    expect(calls[0].rows).toMatchObject({ price_cop: 200000 });
  });

  it("stores no level for a recreational package", async () => {
    const calls: Call[] = [];
    const client = fakeClient({ data: { id: PACKAGE_ID } }, calls);

    await savePackage(client, { input: input({ modality: "recreational", level: null }) });

    expect(calls[0].rows).toMatchObject({ modality: "recreational", level: null });
  });

  it("reports the catalog duplicate so the form can show the designed message", async () => {
    const client = fakeClient(duplicate, []);

    await expect(savePackage(client, { input: input() })).resolves.toEqual({ status: "duplicate" });
  });

  it("refuses an inactive discipline before writing anything (ADR-0008)", async () => {
    mocks.disciplinesAreActive.mockResolvedValue(false);
    const calls: Call[] = [];
    const client = fakeClient({ data: { id: PACKAGE_ID } }, calls);

    await expect(savePackage(client, { input: input() })).resolves.toEqual({
      status: "discipline-inactive",
    });
    expect(calls).toHaveLength(0);
  });

  it("refuses a caller who is not an active admin before writing anything", async () => {
    mocks.callerIsActiveAdmin.mockResolvedValue(null);
    const calls: Call[] = [];
    const client = fakeClient({ data: { id: PACKAGE_ID } }, calls);

    await expect(savePackage(client, { input: input() })).resolves.toEqual({ status: "error" });
    expect(calls).toHaveLength(0);
  });

  it("reports a missing package when the update matches no row", async () => {
    const client = fakeClient({ data: null }, []);

    await expect(savePackage(client, { id: PACKAGE_ID, input: input() })).resolves.toEqual({
      status: "not-found",
    });
  });

  it("reports an error without leaking the database message", async () => {
    const client = fakeClient({ error: { code: "42501", message: "permission denied" } }, []);
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(savePackage(client, { input: input() })).resolves.toEqual({ status: "error" });
    expect(logged).toHaveBeenCalledWith(expect.stringContaining("42501"));
  });
});
