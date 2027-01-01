import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { OTHER_GUARDIAN } from "@/lib/onboarding/schema";

import { NOBODY_STAYS } from "./change";
import { acceptChange, cancelChange, loadGuardians, loadPendingChange, postponeChange, requestChange } from "./data";

type Client = Parameters<typeof loadGuardians>[0];
type Failure = { code: string; message: string };

const ID = "33333333-3333-4333-8333-333333333333";
const CHANGE = "44444444-4444-4444-8444-444444444444";
const SEEN = [{ id: "g1", updated_at: "2027-01-01T00:00:00Z" }];

const row = (id: string, full_name: string, is_primary: boolean) => ({
  id,
  updated_at: "2027-01-01T00:00:00Z",
  is_primary,
  full_name,
  first_name: full_name.split(" ")[0],
  second_name: null,
  first_surname: full_name.split(" ")[1],
  second_surname: null,
  doc_type: is_primary ? "CC" : null,
  doc_number: is_primary ? "52000111" : null,
  relationship: is_primary ? "Madre" : "Padre",
  phone: is_primary ? "3100000001" : "3100000002",
});
const marta = row("g1", "Marta Gómez", true);
const julio = row("g2", "Julio Ríos", false);

const asked = {
  id: CHANGE,
  requested_at: "2027-01-03T15:32:00Z",
  guardian_id: null as string | null,
  keep_id: "g1" as string | null,
  full_name: "Carlos Ramírez" as string | null,
  first_name: "Carlos" as string | null,
  second_name: null,
  first_surname: "Ramírez" as string | null,
  second_surname: null,
  relationship: "Otro" as string | null,
  phone: "3105550199" as string | null,
  requester: { first_name: "Ada", first_surname: "Silva" } as { first_name: string; first_surname: string } | null,
};

function clientWith({ change = null, error = null, answer = "saved" }: { change?: typeof asked | null; error?: Failure | null; answer?: unknown } = {}) {
  const rpc = vi.fn(async () => ({ data: error ? null : answer, error }));
  const from = (table: string) => {
    const result = { data: error ? null : table === "guardians" ? [marta, julio] : change, error };
    const query = Object.assign(Promise.resolve(result), {
      select: () => query,
      eq: () => query,
      order: () => query,
      maybeSingle: async () => result,
    });
    return query;
  };
  return { rpc, client: { from, rpc } as unknown as Client };
}

describe("loadPendingChange (L102)", () => {
  it("nothing waits", async () => {
    expect(await loadPendingChange(clientWith().client, ID)).toBeNull();
  });

  it("somebody new: as the admin wrote it, without a document", async () => {
    expect(await loadPendingChange(clientWith({ change: asked }).client, ID)).toEqual({
      id: CHANGE,
      next: { name: "Carlos Ramírez", relationship: "Otro", phone: "3105550199" },
      stays: { id: "g1", name: "Marta Gómez", relationship: "Madre", phone: "3100000001", isMain: true },
      leaves: [expect.objectContaining({ id: "g2" })],
      requestedAt: asked.requested_at,
      requestedBy: "Ada Silva",
      prefill: {
        name: { firstName: "Carlos", secondName: "", firstSurname: "Ramírez", secondSurname: "" },
        docType: "",
        docNumber: "",
        relationship: "Otro",
      },
    });
  });

  it("a registered guardian: as it is today, and only an admin reads who asked", async () => {
    const change = { ...asked, guardian_id: "g2", keep_id: null, full_name: null, first_name: null, first_surname: null, relationship: null, phone: null, requester: null };
    expect(await loadPendingChange(clientWith({ change }).client, ID)).toMatchObject({
      next: { name: "Julio Ríos", relationship: "Padre", phone: "3100000002" },
      stays: null,
      leaves: [{ id: "g1" }],
      requestedBy: null,
    });
  });
});

it("loadGuardians: the main one first, with what the form saw", async () => {
  const { guardians, seen } = await loadGuardians(clientWith().client, ID);
  expect(guardians.map(({ id, isMain }) => [id, isMain])).toEqual([["g1", true], ["g2", false]]);
  expect(seen).toEqual([marta, julio].map(({ id, updated_at }) => ({ id, updated_at })));
});

describe("requestChange", () => {
  const person = { firstName: "Carlos", secondName: "", firstSurname: "Ramírez", secondSurname: "", relationship: "Otro", phone: "310 555 0199" };

  it("a registered guardian goes by id alone", async () => {
    const { client, rpc } = clientWith();
    expect(await requestChange(client, ID, { guardianId: "g2", keepId: NOBODY_STAYS }, SEEN)).toEqual({ status: "saved" });
    expect(rpc).toHaveBeenCalledWith("request_guardian_change", {
      p_athlete_id: ID,
      p_seen: SEEN,
      p_values: { guardian_id: "g2", keep_id: null },
    });
  });

  it("another person goes with names, relationship and phone", async () => {
    const { client, rpc } = clientWith({ answer: "changed" });
    expect(await requestChange(client, ID, { ...person, guardianId: OTHER_GUARDIAN, keepId: "g1" }, SEEN)).toEqual({ status: "changed" });
    expect(rpc).toHaveBeenCalledWith("request_guardian_change", {
      p_athlete_id: ID,
      p_seen: SEEN,
      p_values: {
        guardian_id: null,
        keep_id: "g1",
        first_name: "Carlos",
        second_name: null,
        first_surname: "Ramírez",
        second_surname: null,
        relationship: "Otro",
        phone: "3105550199",
      },
    });
  });

  it("an incomplete form or a wrong id never reaches the database", async () => {
    const { client, rpc } = clientWith();
    expect(await requestChange(client, ID, {}, SEEN)).toMatchObject({ status: "invalid" });
    expect(await requestChange(client, "x", { guardianId: "g2", keepId: "g1" }, SEEN)).toEqual({ status: "error" });
    expect(await cancelChange(client, "x")).toEqual({ status: "error" });
    expect(rpc).not.toHaveBeenCalled();
  });
});

const ACCEPTANCE: Parameters<typeof acceptChange>[2] = {
  seen: { isMinor: true, documents: [], guardians: [] },
  ip: null,
  userAgent: null,
  consent: { guardian: null },
};

it.each(["cancelled", "accepted"])("cancelChange: %s", async (answer) => {
  expect(await cancelChange(clientWith({ answer }).client, CHANGE)).toEqual({ status: answer });
});

it.each(["accepted", "changed", "cancelled"])("acceptChange: %s", async (answer) => {
  const { client, rpc } = clientWith({ answer });
  expect(await acceptChange(client, CHANGE, ACCEPTANCE)).toBe(answer);
  expect(rpc).toHaveBeenCalledWith("accept_guardian_change", expect.objectContaining({ p_change_id: CHANGE }));
});

it("an answer that nobody knows is a failure, never an acceptance", async () => {
  await expect(acceptChange(clientWith({ answer: null }).client, CHANGE, ACCEPTANCE)).rejects.toThrow(/unexpected answer$/);
  expect(await cancelChange(clientWith({ answer: null }).client, CHANGE)).toEqual({ status: "error" });
});

it("errors carry the function or the table, and the code: never the data of a family", async () => {
  const { client } = clientWith({ error: { code: "42501", message: "Failing row contains (Carlos Ramírez)" } });
  await expect(loadGuardians(client, ID)).rejects.toThrow(/^guardians: 42501$/);
  await expect(loadPendingChange(client, ID)).rejects.toThrow(/^guardian_changes: 42501$/);
  await expect(requestChange(client, ID, { guardianId: "g2", keepId: "g1" }, SEEN)).rejects.toThrow(/^request_guardian_change: 42501$/);
  await expect(cancelChange(client, CHANGE)).rejects.toThrow(/^cancel_guardian_change: 42501$/);
  await expect(acceptChange(client, CHANGE, ACCEPTANCE)).rejects.toThrow(/^accept_guardian_change: 42501$/);
  await expect(postponeChange(client, CHANGE)).rejects.toThrow(/^postpone_guardian_change: 42501$/);
});
