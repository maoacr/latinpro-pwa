import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({ callerIsActiveAdmin: vi.fn(), provisionAccount: vi.fn() }));
vi.mock("@/lib/accounts/provision-account", async (original) => ({
  ...(await original<object>()),
  ...mocks,
}));

const saveProfilePhoto = vi.hoisted(() => vi.fn());
vi.mock("@/lib/photos/store", () => ({ saveProfilePhoto }));

import type { AccountClients } from "@/lib/accounts/provision-account";

import { createCoach } from "./create-coach";
import type { CoachFormValues } from "./schema";

/* The account itself (username, rollback, audit) is covered by create-athlete.test.ts. */

const ADMIN_ID = "11111111-1111-4111-8111-111111111111";
const DOC = "1023456789";
const COACH_ID = "22222222-2222-4222-8222-222222222222";
const clients = { session: {}, admin: {} } as unknown as AccountClients;

const input = (override: Partial<CoachFormValues> = {}): CoachFormValues => ({
  firstName: " Laura ",
  secondName: "",
  firstSurname: "Pérez",
  secondSurname: "",
  docType: "CC",
  docNumber: DOC,
  ...override,
});

beforeEach(() => {
  mocks.callerIsActiveAdmin.mockReset().mockResolvedValue(ADMIN_ID);
  mocks.provisionAccount.mockReset().mockResolvedValue({ status: "created", username: "lauraperez", userId: COACH_ID });
  saveProfilePhoto.mockReset().mockResolvedValue({ status: "saved" });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("createCoach (ADR-0006)", () => {
  it("creates an adult account with role coach and a coach.created audit row", async () => {
    expect(await createCoach(input(), clients)).toEqual({ status: "created", username: "lauraperez" });
    expect(mocks.provisionAccount).toHaveBeenCalledExactlyOnceWith(clients.admin, {
      role: "coach",
      isMinor: false,
      identity: {
        firstName: "Laura",
        secondName: null,
        firstSurname: "Pérez",
        secondSurname: null,
        docType: "CC",
        docNumber: DOC,
      },
      actorId: ADMIN_ID,
      logPrefix: "createCoach",
      audit: { action: "coach.created", details: {} },
    });
  });

  it("saves the optional photo once the account exists", async () => {
    const photo = new Blob(["x"]);
    expect(await createCoach(input(), clients, photo)).toEqual({ status: "created", username: "lauraperez" });
    expect(saveProfilePhoto).toHaveBeenCalledExactlyOnceWith(clients, COACH_ID, photo);

    saveProfilePhoto.mockClear();
    await createCoach(input(), clients);
    mocks.provisionAccount.mockResolvedValue({ status: "duplicate" });
    expect(await createCoach(input(), clients, photo)).toEqual({ status: "duplicate" });
    expect(saveProfilePhoto).not.toHaveBeenCalled();
  });

  it("keeps the coach and says so when only the photo fails", async () => {
    saveProfilePhoto.mockResolvedValue({ status: "error" });
    expect(await createCoach(input(), clients, new Blob(["x"]))).toEqual({
      status: "created",
      username: "lauraperez",
      photoFailed: true,
    });
  });

  it("ignores a role or minor flag sent by the client", async () => {
    await createCoach({ ...input(), role: "admin", isMinor: true }, clients);
    expect(mocks.provisionAccount.mock.calls[0][1]).toMatchObject({ role: "coach", isMinor: false });
  });

  it("refuses a caller who is not an active admin before reading the input", async () => {
    mocks.callerIsActiveAdmin.mockResolvedValue(null);
    expect(await createCoach(input({ firstName: "" }), clients)).toEqual({ status: "forbidden" });
    expect(mocks.provisionAccount).not.toHaveBeenCalled();
  });

  it("returns the field errors of an invalid form", async () => {
    expect(await createCoach(input({ firstSurname: " ", docNumber: "12.3" }), clients)).toEqual({
      status: "invalid",
      fieldErrors: {
        firstSurname: "Escribe el primer apellido.",
        docNumber: "Escribe solo números, sin puntos ni espacios.",
      },
    });
    expect(mocks.provisionAccount).not.toHaveBeenCalled();
  });

  it("answers error, without the document in the log, when the caller cannot be checked", async () => {
    mocks.callerIsActiveAdmin.mockRejectedValue(new Error("network"));
    expect(await createCoach(input(), clients)).toEqual({ status: "error" });
    expect(console.error).toHaveBeenCalledWith("createCoach: caller: network");
  });
});
