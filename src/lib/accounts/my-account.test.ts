import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { Database } from "@/lib/supabase/database.types";

import { loadAthleteAccount } from "./my-account";

function clientReturning(result: { data: unknown; error: { code: string } | null }) {
  const single = vi.fn().mockResolvedValue(result);
  const query = { select: () => ({ eq: () => ({ single }) }) };
  return { from: () => query } as unknown as SupabaseClient<Database>;
}

describe("loadAthleteAccount (ADR-0035)", () => {
  it("names what she trains like the rest of the app: Prenivel, levels, Recreativo and Porras (L65)", async () => {
    const gymnastics = { name: "Gimnasia artística", has_levels: true };
    const account = await loadAthleteAccount(
      clientReturning({
        data: {
          first_name: "Sofía",
          first_surname: "Ramírez",
          personal_data: null,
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
      name: "Sofía Ramírez",
      initials: "SR",
      training: [
        "Prenivel · Gimnasia artística",
        "Nivel 2 · Gimnasia artística",
        "Recreativo · Gimnasia artística",
        "Porras",
      ],
      photoUrl: null,
    });
  });

  it("fails with the Postgres code only", async () => {
    await expect(
      loadAthleteAccount(clientReturning({ data: null, error: { code: "42501" } }), "athlete-1"),
    ).rejects.toThrow("profiles: 42501");
  });
});
