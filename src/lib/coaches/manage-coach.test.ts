import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  callerIsActiveAdmin: vi.fn(),
  saveProfilePhoto: vi.fn(),
  removeProfilePhoto: vi.fn(),
}));
vi.mock("@/lib/accounts/provision-account", async (original) => ({
  ...(await original<object>()),
  callerIsActiveAdmin: mocks.callerIsActiveAdmin,
}));
vi.mock("@/lib/photos/store", () => mocks);

import type { AccountClients } from "@/lib/accounts/provision-account";

import { getCoach, removeCoachPhoto, saveCoachPhoto, updateCoach } from "./manage-coach";

const ADMIN_ID = "11111111-1111-4111-8111-111111111111";
const COACH_ID = "22222222-2222-4222-8222-222222222222";

const row = {
  id: COACH_ID,
  username: "lauraperez",
  first_name: "Laura",
  second_name: null,
  first_surname: "Pérez",
  second_surname: "Gil",
  doc_type: "CC",
  doc_number: "1023456789",
  status: "active",
  status_reason_kind: null,
  status_reason: null,
  personal_data: { photo_path: `${COACH_ID}/a.webp`, phone: "3105550103" },
};
const oldNames = { first_name: "Laura", second_name: null, first_surname: "Pérez", second_surname: "Gil" };
const newNames = { first_name: "Lorena", second_name: null, first_surname: "Pérez", second_surname: null };
const form = { firstName: " Lorena ", secondName: "", firstSurname: "Pérez", secondSurname: "" };

type Answer = { data?: unknown; error?: { code?: string; message: string } };

/** Client that filters by id and role, and records its writes. */
function setup({ found = row, audit = {} }: { found?: unknown; audit?: Answer } = {}) {
  const updates: unknown[] = [];
  const inserts: unknown[] = [];
  const filtered = (answer: Answer) => {
    const eq = (column: string, value: unknown) => {
      expect([
        ["id", COACH_ID],
        ["role", "coach"],
      ]).toContainEqual([column, value]);
      return Object.assign(Promise.resolve({ data: null, error: null, ...answer }), {
        eq,
        maybeSingle: async () => ({ data: null, error: null, ...answer }),
      });
    };
    return { eq };
  };
  const client = {
    from: (table: string) => ({
      select: (columns: string) =>
        filtered({ data: found && (columns.startsWith("id") ? found : oldNames) }),
      update: (values: unknown) => {
        updates.push(values);
        return filtered({});
      },
      insert: async (values: unknown) => {
        expect(table).toBe("audit_log");
        inserts.push(values);
        return { error: null, ...audit };
      },
    }),
  };
  return { clients: { session: client, admin: client } as unknown as AccountClients, updates, inserts };
}

beforeEach(() => {
  mocks.callerIsActiveAdmin.mockReset().mockResolvedValue(ADMIN_ID);
  mocks.saveProfilePhoto.mockReset().mockResolvedValue({ status: "saved" });
  mocks.removeProfilePhoto.mockReset().mockResolvedValue({ status: "saved" });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("getCoach", () => {
  it("reads one coach, and nothing for a bad id or someone else", async () => {
    expect(await getCoach(setup().clients.session, COACH_ID)).toEqual({
      id: COACH_ID,
      username: "lauraperez",
      firstName: "Laura",
      secondName: null,
      firstSurname: "Pérez",
      secondSurname: "Gil",
      docType: "CC",
      docNumber: "1023456789",
      photoPath: `${COACH_ID}/a.webp`,
      phone: "3105550103",
      status: "active",
      reason: null,
    });
    const left = { ...row, status: "retired", status_reason_kind: "other", status_reason: "Se fue a otro club" };
    expect(await getCoach(setup({ found: left }).clients.session, COACH_ID)).toMatchObject({
      status: "retired",
      reason: "Se fue a otro club",
    });
    expect(await getCoach(setup({ found: null }).clients.session, COACH_ID)).toBeNull();
    expect(await getCoach(setup().clients.session, "nuevo")).toBeNull();
  });
});

describe("updateCoach (ADR-0006, ADR-0007)", () => {
  it("changes only the names and audits the old and the new ones", async () => {
    const { clients, updates, inserts } = setup();
    const extra = { ...form, docNumber: "999999", username: "x", role: "admin" };
    expect(await updateCoach(COACH_ID, extra, clients)).toEqual({ status: "saved" });
    expect(updates).toEqual([newNames]);
    expect(inserts).toEqual([
      {
        actor_id: ADMIN_ID,
        action: "coach.updated",
        entity: "profiles",
        entity_id: COACH_ID,
        details: { old: oldNames, new: newNames },
      },
    ]);
  });

  it("undoes the change when it cannot be audited", async () => {
    const { clients, updates } = setup({ audit: { error: { message: "down" } } });
    expect(await updateCoach(COACH_ID, form, clients)).toEqual({ status: "error" });
    expect(updates).toEqual([newNames, oldNames]);
  });

  it("refuses whoever is not an active admin, unknown coaches and invalid names", async () => {
    const { clients, updates } = setup();
    expect(await updateCoach("x", form, clients)).toEqual({ status: "not-found" });
    expect(await updateCoach(COACH_ID, { ...form, firstName: " " }, clients)).toEqual({
      status: "invalid",
      fieldErrors: { firstName: "Escribe el primer nombre." },
    });
    expect(await updateCoach(COACH_ID, form, setup({ found: null }).clients)).toEqual({ status: "not-found" });
    mocks.callerIsActiveAdmin.mockResolvedValue(null);
    expect(await updateCoach(COACH_ID, form, clients)).toEqual({ status: "forbidden" });
    expect(updates).toEqual([]);
  });
});

describe("photo of a coach", () => {
  it("saves and removes it for an active admin", async () => {
    const { clients } = setup();
    const photo = new Blob(["x"]);
    expect(await saveCoachPhoto(COACH_ID, photo, clients)).toEqual({ status: "saved" });
    expect(mocks.saveProfilePhoto).toHaveBeenCalledExactlyOnceWith(clients, COACH_ID, photo);
    expect(await removeCoachPhoto(COACH_ID, clients)).toEqual({ status: "saved" });
    expect(mocks.removeProfilePhoto).toHaveBeenCalledExactlyOnceWith(clients, COACH_ID);
  });

  it("uploads nothing for anyone else, or for an account that is not a coach", async () => {
    expect(await saveCoachPhoto(COACH_ID, new Blob(), setup({ found: null }).clients)).toEqual({
      status: "forbidden",
    });
    mocks.callerIsActiveAdmin.mockResolvedValue(null);
    expect(await saveCoachPhoto(COACH_ID, new Blob(), setup().clients)).toEqual({ status: "forbidden" });
    expect(mocks.saveProfilePhoto).not.toHaveBeenCalled();
  });
});
