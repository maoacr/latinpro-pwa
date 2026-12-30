import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { bookClass, cancelClass, loadNoticeHours, loadPersonalizedClass } from "./data";

type Client = Parameters<typeof bookClass>[0];

const ID = "8f1d3c2a-6b4e-4c1d-9a7b-2e5f6a7b8c9d";
const pick = { coachId: "c", date: "2027-01-02", startsAt: "09:00" };

function clientWith(answer: { data?: unknown; error?: { code: string } }) {
  const result = { data: answer.data ?? null, error: answer.error ?? null };
  const rpc = vi.fn(async () => result);
  const settings = { select: () => ({ eq: () => ({ maybeSingle: async () => result }) }) };
  return { client: { rpc, from: () => settings } as unknown as Client, rpc };
}

beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

describe("personalized classes", () => {
  it("books for herself, or for the athlete an admin names", async () => {
    const { client, rpc } = clientWith({ data: { status: "saved" } });
    expect(await bookClass(client, pick)).toEqual({ status: "saved" });
    await bookClass(client, pick, ID);
    expect(rpc).toHaveBeenNthCalledWith(1, "book_personalized_class", {
      p_coach_id: "c",
      p_date: "2027-01-02",
      p_starts_at: "09:00",
      p_athlete_id: undefined,
    });
    expect(rpc).toHaveBeenNthCalledWith(2, "book_personalized_class", expect.objectContaining({ p_athlete_id: ID }));
  });

  it("passes on why not", async () => {
    expect(await bookClass(clientWith({ data: { status: "unavailable" } }).client, pick)).toEqual({ status: "unavailable" });
  });

  it.each([
    ["42501", "forbidden"],
    ["P0002", "forbidden"],
    ["57014", "error"],
  ])("answers %s as %s", async (code, status) => {
    expect(await cancelClass(clientWith({ error: { code } }).client, ID)).toEqual({ status });
  });

  it("does not ask the database for an id that is not one", async () => {
    const { client, rpc } = clientWith({});
    expect(await loadPersonalizedClass(client, "abc")).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("reads the hours of notice, 24 without the setting", async () => {
    expect(await loadNoticeHours(clientWith({ data: { value: 12 } }).client)).toBe(12);
    expect(await loadNoticeHours(clientWith({ data: { value: 0 } }).client)).toBe(0);
    expect(await loadNoticeHours(clientWith({}).client)).toBe(24);
  });
});
