import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({ callerIsActiveAdmin: vi.fn(), provisionAccount: vi.fn() }));
vi.mock("@/lib/accounts/provision-account", async (original) => ({ ...(await original<object>()), ...mocks }));

import { IDENTITY_MESSAGES } from "@/lib/accounts/identity-schema";
import type { AccountClients } from "@/lib/accounts/provision-account";

import { createAdmin, reactivateAdmin, retireAdmin } from "./manage";

/* The account itself (username, rollback, audit) is covered by create-athlete.test.ts. */

const CALLER = "11111111-1111-4111-8111-111111111111";
const ADMIN = "22222222-2222-4222-8222-222222222222";
const input = { firstName: " Andrés ", secondName: "", firstSurname: "Peña", secondSurname: "", docType: "CC", docNumber: "1023456789" };

function setup(answer: { data?: unknown; error?: { code: string } } = {}) {
  const rpc = vi.fn(async () => ({ data: null, error: null, ...answer }));
  return { rpc, clients: { session: { rpc }, admin: {} } as unknown as AccountClients };
}

beforeEach(() => {
  mocks.callerIsActiveAdmin.mockReset().mockResolvedValue(CALLER);
  mocks.provisionAccount.mockReset().mockResolvedValue({ status: "created", username: "andrespena", userId: ADMIN });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("createAdmin (ADR-0006, L97)", () => {
  it("creates an adult with role admin and an admin.created audit row", async () => {
    const { clients } = setup();
    expect(await createAdmin(input, clients)).toEqual({ status: "created", username: "andrespena" });
    expect(mocks.provisionAccount).toHaveBeenCalledExactlyOnceWith(clients.admin, {
      role: "admin",
      isMinor: false,
      identity: { ...input, firstName: "Andrés", secondName: null, secondSurname: null },
      actorId: CALLER,
      logPrefix: "createAdmin",
      audit: { action: "admin.created", details: {} },
    });
  });

  it("creates nothing for who is not an active admin, or with a document no adult has", async () => {
    const { clients } = setup();
    expect(await createAdmin({ ...input, docType: "RC" }, clients)).toEqual({
      status: "invalid",
      fieldErrors: { docType: IDENTITY_MESSAGES.docTypeRequired },
    });
    mocks.callerIsActiveAdmin.mockResolvedValue(null);
    expect(await createAdmin(input, clients)).toEqual({ status: "forbidden" });
    mocks.callerIsActiveAdmin.mockRejectedValue(new Error("down"));
    expect(await createAdmin(input, clients)).toEqual({ status: "error" });
    expect(mocks.provisionAccount).not.toHaveBeenCalled();
  });

  it("says when the document already has an account", async () => {
    mocks.provisionAccount.mockResolvedValue({ status: "duplicate" });
    expect(await createAdmin(input, setup().clients)).toEqual({ status: "duplicate" });
  });
});

describe("retireAdmin and reactivateAdmin (L97)", () => {
  it("sends the reason with the session of the admin", async () => {
    const { rpc, clients } = setup({ data: { status: "saved" } });
    expect(await retireAdmin(clients.session, ADMIN, { reasonKind: "other", reasonText: " Dejó la academia " })).toEqual({ status: "saved" });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("retire_admin", {
      p_admin_id: ADMIN,
      p_reason_kind: "other",
      p_reason: "Dejó la academia",
    });
  });

  it("brings her back", async () => {
    const { rpc, clients } = setup({ data: { status: "saved" } });
    expect(await reactivateAdmin(clients.session, ADMIN)).toEqual({ status: "saved" });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("reactivate_admin", { p_admin_id: ADMIN });
  });

  it.each([
    [{ data: { status: "self" } }, /Tiene que hacerlo otro admin/],
    [{ data: { status: "conflict" } }, /cambió mientras tanto/],
    [{ data: { status: "not_found" } }, /No encontramos/],
    [{ error: { code: "42501" } }, /No tienes permiso/],
  ])("explains %j", async (answer, message) => {
    const result = await retireAdmin(setup(answer).clients.session, ADMIN, { reasonKind: "injury", reasonText: "" });
    expect(result).toEqual({ status: "error", message: expect.stringMatching(message) });
  });

  it("asks nothing to the database without a reason or an id", async () => {
    const { rpc, clients } = setup();
    expect(await retireAdmin(clients.session, ADMIN, { reasonKind: "", reasonText: "" })).toEqual({ status: "error" });
    expect(await retireAdmin(clients.session, "x", { reasonKind: "injury", reasonText: "" })).toMatchObject({ status: "error" });
    expect(await reactivateAdmin(clients.session, "x")).toMatchObject({ status: "error" });
    expect(rpc).not.toHaveBeenCalled();
  });
});
