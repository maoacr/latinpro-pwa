// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./due-days-data", () => ({ loadDueDays: vi.fn() }));
import { loadAdminPayments } from "./admin-data";

const NOW = new Date("2027-01-10T15:00:00Z");
const payment = (n: number, status: string) => ({
  id: `p${n}`,
  status,
  manual: false,
  submitted_at: `2027-01-0${n}T10:00:00Z`,
  confirmed_at: `2027-01-0${n}T12:00:00Z`,
  monthly_charges: { period: "2027-01-01", due_on: null },
  profiles: { first_name: "Sofía", first_surname: "Ramírez" },
});

/** Answers `rows` and remembers how it was asked. */
function clientWith(rows: unknown[]) {
  const asked: Array<[string, ...unknown[]]> = [];
  const query: Record<string, unknown> = { then: (done: (answer: unknown) => void) => done({ data: rows, error: null }) };
  for (const name of ["select", "eq", "order", "limit"]) {
    query[name] = (...args: unknown[]) => {
      asked.push([name, ...args]);
      return query;
    };
  }
  return { client: { from: () => query } as unknown as Parameters<typeof loadAdminPayments>[0], asked };
}

const filters = { tab: "confirmed", month: null, overdue: false, shown: 2 } as const;

describe("the list of payments of the admin", () => {
  it("brings the newest confirmed ones and says when there are more", async () => {
    const { client, asked } = clientWith([3, 2, 1].map((n) => payment(n, "confirmed")));
    const { rows, more } = await loadAdminPayments(client, filters, NOW);
    expect(rows.map(({ paymentId }) => paymentId)).toEqual(["p3", "p2"]);
    expect(more).toBe(true);
    expect(asked).toContainEqual(["order", "confirmed_at", { ascending: false }]);
    expect(asked).toContainEqual(["limit", 3]);
  });

  it("does not offer more when that is all", async () => {
    const { client } = clientWith([payment(1, "confirmed")]);
    expect(await loadAdminPayments(client, filters, NOW)).toMatchObject({ rows: [{ paymentId: "p1" }], more: false });
  });

  it("never cuts what waits for the admin: oldest receipt first", async () => {
    const { client, asked } = clientWith([3, 1, 2].map((n) => payment(n, "to_confirm")));
    const { rows, more } = await loadAdminPayments(client, { ...filters, tab: "to_confirm" }, NOW);
    expect(rows.map(({ paymentId }) => paymentId)).toEqual(["p1", "p2", "p3"]);
    expect(more).toBe(false);
    expect(asked.map(([name]) => name)).not.toContain("limit");
  });
});
