import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { Database } from "@/lib/supabase/database.types";

import { loadAccount } from "./my-account";

function clientReturning(result: { data: unknown; error: { code: string } | null }) {
  const single = vi.fn().mockResolvedValue(result);
  const query = { select: () => ({ eq: () => ({ single }) }) };
  return { from: () => query } as unknown as SupabaseClient<Database>;
}

const row = {
  username: "sofiaramirez",
  first_name: "Sofía",
  second_name: null,
  first_surname: "Ramírez",
  second_surname: "Gómez",
  doc_type: "TI",
  doc_number: "1072345678",
  personal_data: null,
  enrollments: [],
  groups: [],
};

describe("loadAccount (ADR-0035)", () => {
  it("names what she trains like the rest of the app: Prenivel, levels, Recreativo and Porras (L65)", async () => {
    const gymnastics = { name: "Gimnasia artística", has_levels: true };
    const account = await loadAccount(
      clientReturning({
        data: {
          ...row,
          enrollments: [
            { modality: "competitive", level: 0, disciplines: gymnastics },
            { modality: "competitive", level: 2, disciplines: gymnastics },
            { modality: "recreational", level: null, disciplines: gymnastics },
            { modality: "recreational", level: null, disciplines: { name: "Porras", has_levels: false } },
          ],
        },
        error: null,
      }),
      "athlete-1",
    );
    expect(account).toEqual({
      names: { firstName: "Sofía", secondName: null, firstSurname: "Ramírez", secondSurname: "Gómez" },
      initials: "SR",
      photoUrl: null,
      username: "sofiaramirez",
      docType: "TI",
      docNumber: "1072345678",
      phone: null,
      training: [
        "Prenivel · Gimnasia artística",
        "Nivel 2 · Gimnasia artística",
        "Recreativo · Gimnasia artística",
        "Porras",
      ],
      leads: [],
    });
  });

  it("brings the phone of a coach or an admin", async () => {
    const data = { ...row, personal_data: { photo_path: null, phone: "3001234567" } };
    expect(await loadAccount(clientReturning({ data, error: null }), "coach-1")).toMatchObject({
      phone: "3001234567",
      training: [],
    });
  });

  it("names once each discipline a coach leads", async () => {
    const leading = (...names: string[]) => names.map((name) => ({ disciplines: { name } }));
    const data = { ...row, groups: leading("Porras", "Gimnasia artística", "Porras") };
    expect(await loadAccount(clientReturning({ data, error: null }), "coach-1")).toMatchObject({
      leads: ["Gimnasia artística", "Porras"],
    });
  });

  it("fails with the Postgres code only", async () => {
    await expect(loadAccount(clientReturning({ data: null, error: { code: "42501" } }), "athlete-1")).rejects.toThrow(
      "profiles: 42501",
    );
  });
});
