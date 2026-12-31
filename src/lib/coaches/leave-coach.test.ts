import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { deleteProfilePhotos, deleteFilesOf } = vi.hoisted(() => ({ deleteProfilePhotos: vi.fn(), deleteFilesOf: vi.fn() }));
vi.mock("@/lib/photos/store", () => ({ deleteProfilePhotos }));
vi.mock("@/lib/documents/store", () => ({ deleteFilesOf }));

import type { AccountClients } from "@/lib/accounts/provision-account";

import { REPLACEMENT_REQUIRED, parseRetireCoach } from "./leave";
import { coachDeletionBlock, deleteCoach, reactivateCoach, retireCoach } from "./leave-coach";

const COACH = "22222222-2222-4222-8222-222222222222";
const OTHER = "33333333-3333-4333-8333-333333333333";
const GROUP = "44444444-4444-4444-8444-444444444444";
const CLASS = "55555555-5555-4555-8555-555555555555";

function setup(answer: { data?: unknown; error?: { code: string } }) {
  const rpc = vi.fn(async () => ({ data: null, error: null, ...answer }));
  const admin = {};
  return { rpc, clients: { session: { rpc }, admin } as unknown as AccountClients };
}

beforeEach(() => {
  deleteProfilePhotos.mockReset();
  deleteFilesOf.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("parseRetireCoach (L56, L80)", () => {
  const values = { reasonKind: "other", reasonText: " Se fue ", replacements: { [GROUP]: OTHER } };

  it("gives the reason and who takes each group", () => {
    expect(parseRetireCoach(values, [GROUP])).toEqual({
      success: true,
      data: { reasonKind: "other", reason: "Se fue", groups: [{ groupId: GROUP, coachId: OTHER }] },
    });
  });

  it("asks for a reason and for a coach for every group", () => {
    expect(parseRetireCoach({ reasonKind: "", reasonText: "", replacements: { [GROUP]: "" } }, [GROUP])).toEqual({
      success: false,
      errors: { reason: { reasonKind: "Selecciona un motivo." }, replacements: { [GROUP]: REPLACEMENT_REQUIRED } },
    });
  });

  it("refuses groups that are not ids", () => {
    expect(parseRetireCoach({ ...values, replacements: { x: OTHER } }, ["x"]).success).toBe(false);
  });
});

describe("retireCoach", () => {
  const input = { reasonKind: "injury" as const, reason: null, groups: [{ groupId: GROUP, coachId: OTHER }] };

  it("sends the reason, the groups and the classes the admin saw", async () => {
    const { rpc, clients } = setup({ data: { status: "saved" } });
    expect(await retireCoach(clients.session, COACH, input, { classIds: [CLASS], makeup: null })).toEqual({ status: "saved" });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("retire_coach", {
      p_coach_id: COACH,
      p_reason_kind: "injury",
      p_reason: undefined,
      p_groups: [{ group_id: GROUP, coach_id: OTHER }],
      p_confirmed: [CLASS],
    });
  });

  it("answers the classes to confirm", async () => {
    const result = await retireCoach(setup({ data: { status: "confirm", classes: [] } }).clients.session, COACH, input, null);
    expect(result).toEqual({ status: "confirm", affected: { classes: [], groupClasses: [], groups: [] } });
  });

  it.each([
    [{ data: { status: "groups" } }, /Sus grupos/],
    [{ data: { status: "conflict" } }, /cambió mientras tanto/],
    [{ data: { status: "not_found" } }, /No encontramos/],
    [{ error: { code: "42501" } }, /No tienes permiso para cambiar entrenadores/],
  ])("explains %j", async (answer, message) => {
    const result = await retireCoach(setup(answer).clients.session, COACH, input, null);
    expect(result).toEqual({ status: "error", message: expect.stringMatching(message) });
  });

  it("asks nothing to the database with an id that is not one", async () => {
    const { rpc, clients } = setup({});
    expect(await retireCoach(clients.session, "x", input, null)).toMatchObject({ status: "error" });
    expect(await reactivateCoach(clients.session, "x")).toMatchObject({ status: "error" });
    expect(await deleteCoach("x", clients)).toEqual({ status: "not-found" });
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("reactivateCoach", () => {
  it("brings her back", async () => {
    const { rpc, clients } = setup({ data: { status: "saved" } });
    expect(await reactivateCoach(clients.session, COACH)).toEqual({ status: "saved" });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("reactivate_coach", { p_coach_id: COACH });
  });
});

describe("deleteCoach", () => {
  it("deletes the files of her photo and her documents once the account is gone", async () => {
    const { rpc, clients } = setup({ data: { status: "deleted" } });
    expect(await deleteCoach(COACH, clients)).toEqual({ status: "deleted" });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("delete_coach", { p_coach_id: COACH });
    expect(deleteProfilePhotos).toHaveBeenCalledExactlyOnceWith(clients.admin, COACH);
    expect(deleteFilesOf).toHaveBeenCalledExactlyOnceWith(clients.admin, COACH);
  });

  it.each([
    [{ data: { status: "history" } }, "history"],
    [{ data: { status: "groups" } }, "groups"],
    [{ data: { status: "not_found" } }, "not-found"],
    [{ error: { code: "42501" } }, "forbidden"],
    [{ error: { code: "23503" } }, "error"],
  ])("keeps everything on %j", async (answer, status) => {
    expect(await deleteCoach(COACH, setup(answer).clients)).toEqual({ status });
    expect(deleteProfilePhotos).not.toHaveBeenCalled();
    expect(deleteFilesOf).not.toHaveBeenCalled();
  });
});

describe("coachDeletionBlock", () => {
  it("reads why she cannot be deleted, and throws when it cannot be read", async () => {
    expect(await coachDeletionBlock(setup({ data: "history" }).clients.session, COACH)).toBe("history");
    expect(await coachDeletionBlock(setup({ data: null }).clients.session, COACH)).toBeNull();
    await expect(coachDeletionBlock(setup({ error: { code: "42501" } }).clients.session, COACH)).rejects.toThrow("42501");
  });
});
