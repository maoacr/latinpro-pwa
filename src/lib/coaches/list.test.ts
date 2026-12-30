import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { listCoaches } from "./list";

type Client = Parameters<typeof listCoaches>[0];

function clientWith(answer: { data?: unknown; error?: { message: string } }) {
  const eq = vi.fn(async () => ({ data: answer.data ?? null, error: answer.error ?? null }));
  const client = { from: () => ({ select: () => ({ eq }) }) } as unknown as Client;
  return { client, eq };
}

const gym = { id: "g", disciplines: { name: "Gimnasia artística" } };

describe("listCoaches", () => {
  it("counts groups, joins disciplines once and puts inactive coaches last", async () => {
    const { client, eq } = clientWith({
      data: [
        { id: "1", first_name: "Ana", first_surname: "Moreno", status: "inactive", groups: [] },
        { id: "2", first_name: "Laura", first_surname: "Pérez", status: "active", groups: [gym, gym] },
        { id: "3", first_name: "Diego", first_surname: "Castro", status: "active", groups: [] },
      ],
    });
    expect(await listCoaches(client)).toEqual([
      { id: "3", name: "Diego Castro", status: "active", disciplines: [], groupCount: 0 },
      { id: "2", name: "Laura Pérez", status: "active", disciplines: ["Gimnasia artística"], groupCount: 2 },
      { id: "1", name: "Ana Moreno", status: "inactive", disciplines: [], groupCount: 0 },
    ]);
    expect(eq).toHaveBeenCalledExactlyOnceWith("role", "coach");
  });

  it("throws so the screen shows its load error", async () => {
    await expect(listCoaches(clientWith({ error: { message: "down" } }).client)).rejects.toThrow(
      "profiles: down",
    );
  });
});
