import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";

import { AUDIT_PAGE, loadAudit } from "./data";
import type { AuditFilters } from "./filters";

vi.mock("server-only", () => ({}));

const ADMIN = "00000000-0000-4000-8000-0000000000a1";
const NONE: AuditFilters = { area: null, q: "", from: "", to: "", page: 1 };
const NOW = new Date("2027-01-20T12:00:00Z");

const entry = (id: number) => ({
  id,
  at: "2027-01-12T20:05:00+00:00",
  actorId: ADMIN,
  theme: "account",
  changes: [{ action: "profile.photo_set", entity: "profiles", entityId: ADMIN, details: {} }],
});

function fake({ found = [] as string[], count = 1, error = null as { code: string } | null } = {}) {
  const or = vi.fn();
  const people = Object.assign(Promise.resolve({ data: found.map((id) => ({ id })), error: null }), { or });
  or.mockReturnValue(people);
  const rpc = vi.fn(async () => ({
    data: { entries: Array.from({ length: count }, (_, id) => entry(id)), names: { [ADMIN]: "Ada Silva" }, withoutLevels: [] },
    error,
  }));
  const from = vi.fn(() => ({ select: () => people }));
  return { client: { from, rpc } as unknown as SupabaseClient, rpc, from, or };
}

describe("loadAudit", () => {
  it("asks for a page and one more, and tells it in words", async () => {
    const { client, rpc, from } = fake({ count: AUDIT_PAGE + 1 });
    const { entries, hasMore } = await loadAudit(client, { ...NONE, area: "athletes", from: "2027-01-01", page: 3 }, NOW);
    expect(from).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledWith("audit_entries", {
      p_area: "athletes",
      p_people: undefined,
      p_from: "2027-01-01",
      p_to: undefined,
      p_limit: AUDIT_PAGE + 1,
      p_offset: 2 * AUDIT_PAGE,
    });
    expect(hasMore).toBe(true);
    expect(entries).toHaveLength(AUDIT_PAGE);
    expect(entries[0].title).toBe("Ada Silva cambió la foto");
  });

  it("looks for the people of the search first, without their accents in the username", async () => {
    const { client, rpc, or } = fake({ found: [ADMIN] });
    await loadAudit(client, { ...NONE, q: "Sofía (x)" }, NOW);
    expect(or).toHaveBeenCalledTimes(2);
    expect(or.mock.calls[0][0]).toContain("first_name.ilike.%Sofía%");
    expect(or.mock.calls[0][0]).toContain("username.ilike.%sofia%");
    expect(rpc).toHaveBeenCalledWith("audit_entries", expect.objectContaining({ p_people: [ADMIN] }));
  });

  it.each(["nadie", "()"])("finds nothing when nobody is called %s", async (q) => {
    const { client, rpc } = fake();
    expect(await loadAudit(client, { ...NONE, q }, NOW)).toEqual({ entries: [], hasMore: false });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("says only the code when it fails", async () => {
    const { client } = fake({ error: { code: "42501" } });
    await expect(loadAudit(client, NONE, NOW)).rejects.toThrow("audit_entries: 42501");
  });
});
