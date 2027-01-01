import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { EMPTY_STEP_VALUES, MESSAGES } from "@/lib/onboarding/schema";

import { correctAthleteContact } from "./correct-contact";

type Client = Parameters<typeof correctAthleteContact>[0];

const ID = "33333333-3333-4333-8333-333333333333";
const SEEN = { phone: null };

function clientWith(personal: { completed_at: string | null } | null, error: { code: string; message: string } | null = null) {
  const rpc = vi.fn(async () => ({ data: error ? null : "saved", error }));
  const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: personal, error: null }) };
  return { rpc, client: { from: () => query, rpc } as unknown as Client };
}

const phoneAlone = { ...EMPTY_STEP_VALUES.contacto, phone: "300 123 4567", hasAddress: false };

describe("correctAthleteContact (ADR-0036, L96)", () => {
  it("before her first login the phone can go alone", async () => {
    for (const personal of [null, { completed_at: null }]) {
      const { client, rpc } = clientWith(personal);
      expect(await correctAthleteContact(client, ID, "contacto", phoneAlone, SEEN)).toEqual({ status: "saved" });
      expect(rpc).toHaveBeenCalledWith("save_athlete_contact", {
        p_athlete_id: ID,
        p_section: "contacto",
        p_seen: SEEN,
        p_values: { phone: "3001234567" },
      });
    }
    const { client, rpc } = clientWith(null);
    expect(await correctAthleteContact(client, ID, "contacto", { ...phoneAlone, phone: "300" }, SEEN)).toEqual({
      status: "invalid",
      fieldErrors: { phone: MESSAGES.phoneInvalid },
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("after it, the address cannot go missing, whatever the request says", async () => {
    const { client, rpc } = clientWith({ completed_at: "2026-12-31" });
    expect(await correctAthleteContact(client, ID, "contacto", phoneAlone, SEEN)).toMatchObject({
      status: "invalid",
      fieldErrors: { neighborhood: MESSAGES.neighborhoodRequired },
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ["her health", ID, "salud"],
    ["her birth date", ID, "identidad"],
    ["somebody without an id", "x", "contacto"],
  ])("refuses %s", async (_, id, section) => {
    const { client, rpc } = clientWith(null);
    expect(await correctAthleteContact(client, id, section, phoneAlone, SEEN)).toEqual({ status: "error" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("fails with the function and the code, never with the data", async () => {
    const { client } = clientWith(null, { code: "42501", message: "Failing row contains (3001234567)" });
    await expect(correctAthleteContact(client, ID, "contacto", phoneAlone, SEEN)).rejects.toThrow(
      /^save_athlete_contact: 42501$/,
    );
  });
});
