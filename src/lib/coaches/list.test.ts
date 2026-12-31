import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { listCoaches } from "./list";

type Client = Parameters<typeof listCoaches>[0];

function clientWith(answer: { data?: unknown; error?: { message: string } }) {
  const eq = vi.fn(async () => ({ data: answer.data ?? null, error: answer.error ?? null }));
  const createSignedUrls = async (paths: string[]) => ({
    data: paths.map((path) => ({ path, signedUrl: `https://storage.test/${path}`, error: null })),
    error: null,
  });
  const without = Promise.resolve({ data: [{ id: "3" }], error: null });
  const client = {
    from: (table: string) => ({ select: () => (table === "coaches_without_personalized" ? without : { eq }) }),
    storage: { from: () => ({ createSignedUrls }) },
  } as unknown as Client;
  return { client, eq };
}

const gym = { id: "g", disciplines: { name: "Gimnasia artística" } };

describe("listCoaches", () => {
  it("counts groups, joins disciplines once, links photos and puts inactive coaches last", async () => {
    const { client, eq } = clientWith({
      data: [
        { id: "1", first_name: "Ana", first_surname: "Moreno", status: "retired", status_reason_kind: "city_change", status_reason: null, groups: [], personal_data: null },
        { id: "2", first_name: "Laura", first_surname: "Pérez", status: "active", groups: [gym, gym], personal_data: { photo_path: "2/a.webp" } },
        { id: "3", first_name: "Diego", first_surname: "Castro", status: "active", groups: [], personal_data: { photo_path: null } },
      ],
    });
    expect(await listCoaches(client)).toEqual([
      { id: "3", name: "Diego Castro", status: "active", reason: null, disciplines: [], groupCount: 0, takesPersonalized: false, initials: "DC", photoUrl: null },
      { id: "2", name: "Laura Pérez", status: "active", reason: null, disciplines: ["Gimnasia artística"], groupCount: 2, takesPersonalized: true, initials: "LP", photoUrl: "https://storage.test/2/a.webp" },
      { id: "1", name: "Ana Moreno", status: "retired", reason: "Cambio de ciudad", disciplines: [], groupCount: 0, takesPersonalized: true, initials: "AM", photoUrl: null },
    ]);
    expect(eq).toHaveBeenCalledExactlyOnceWith("role", "coach");
  });

  it("throws so the screen shows its load error", async () => {
    await expect(listCoaches(clientWith({ error: { message: "down" } }).client)).rejects.toThrow(
      "profiles: down",
    );
  });
});
