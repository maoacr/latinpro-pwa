import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const result = { data: [{ id: "k" }] as unknown[] | null, error: null as { code: string } | null };
const chain = {
  update: vi.fn(() => chain),
  insert: vi.fn(() => chain),
  delete: vi.fn(() => chain),
  eq: vi.fn(() => chain),
  in: vi.fn(() => chain),
  select: vi.fn(async () => result),
  then: (resolve: (value: unknown) => void) => resolve(result),
};
const from = vi.fn(() => chain);
const rpc = vi.fn(async (): Promise<unknown> => ({ data: "saved", error: null }));
const isAdmin = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from, rpc }) }));
vi.mock("@/lib/athletes/create-athlete", () => ({ callerIsActiveAdmin: (...args: unknown[]) => isAdmin(...args) }));

const { deleteBrebKeysAction, saveAcademyRulesAction, saveBrebKeyAction } = await import("./actions");

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const values = { label: "", key: "@nueva", accountHolder: "" };

describe("Bre-B key actions (P4c; ADR-0034)", () => {
  beforeEach(() => {
    from.mockClear();
    chain.in.mockClear();
    result.data = [{ id: "k" }];
    result.error = null;
    isAdmin.mockReset().mockResolvedValue("admin-id");
  });

  it("refuses a non-admin without touching the table", async () => {
    isAdmin.mockResolvedValue(null);
    expect(await saveBrebKeyAction(null, values)).toEqual({ status: "forbidden" });
    expect(await deleteBrebKeysAction([A])).toEqual({ status: "forbidden" });
    expect(from).not.toHaveBeenCalled();
  });

  it("validates the form before anything else", async () => {
    expect(await saveBrebKeyAction(null, { ...values, key: " " })).toMatchObject({ status: "invalid" });
    expect(from).not.toHaveBeenCalled();
  });

  it("maps a duplicate key and an edit of a key deleted meanwhile", async () => {
    result.error = { code: "23505" };
    expect(await saveBrebKeyAction(null, values)).toEqual({ status: "duplicate" });
    result.error = null;
    result.data = [];
    expect(await saveBrebKeyAction(A, values)).toEqual({ status: "missing" });
  });

  it("deletes several keys in one statement and maps the last active key refusal", async () => {
    expect(await deleteBrebKeysAction([A, B])).toEqual({ status: "saved" });
    expect(chain.in).toHaveBeenCalledTimes(1);
    expect(chain.in).toHaveBeenCalledWith("id", [A, B]);
    result.error = { code: "P0001" };
    expect(await deleteBrebKeysAction([A, B])).toEqual({ status: "last_key" });
  });

  it("refuses an empty or malformed id list", async () => {
    expect(await deleteBrebKeysAction([])).toEqual({ status: "error" });
    expect(await deleteBrebKeysAction(["x"])).toEqual({ status: "error" });
    expect(from).not.toHaveBeenCalled();
  });
});

describe("saveAcademyRulesAction (ADR-0036)", () => {
  beforeEach(() => {
    rpc.mockClear();
    isAdmin.mockReset().mockResolvedValue("admin-id");
  });

  it("saves what an admin changed", async () => {
    expect(await saveAcademyRulesAction({ noticeHours: 48 }, "2027-02-01")).toEqual({ status: "saved" });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("save_academy_rules", { p_notice_hours: 48 });
  });

  it("refuses a non-admin, a value that is not offered and a rule that is not one", async () => {
    expect(await saveAcademyRulesAction({ noticeHours: 1 }, "2027-02-01")).toEqual({ status: "error" });
    expect(await saveAcademyRulesAction({ lockout_user_max: 99 } as never, "2027-02-01")).toEqual({ status: "error" });
    expect(await saveAcademyRulesAction({ dueDay: 8 }, "mañana")).toEqual({ status: "error" });
    isAdmin.mockResolvedValue(null);
    expect(await saveAcademyRulesAction({ noticeHours: 48 }, "2027-02-01")).toEqual({ status: "forbidden" });
    expect(rpc).not.toHaveBeenCalled();
  });
});
