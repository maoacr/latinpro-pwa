import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { MATEO, SOFIA, USER, makeClass } from "@/components/attendance/testing";

import { loadBoard, loadCoachDays, saveMarks } from "./data";
import { newMark } from "./marks";

type Client = Parameters<typeof saveMarks>[0];
const clientWith = (rpc: (...args: unknown[]) => unknown) => ({ rpc: vi.fn(async (...args) => rpc(...args)) }) as unknown as Client;

const item = makeClass();
const sentAt = "2026-12-30T21:10:00.000Z";
const markedAt = "2026-12-30T21:09:00+00:00";
const mark = (athleteId: string, change = {}) => ({
  ...newMark(item, { userId: USER, athleteId, status: "present" }),
  ...change,
});

describe("saveMarks", () => {
  afterEach(() => vi.restoreAllMocks());

  it("saves class by class and answers for each mark", async () => {
    const [first, second] = [mark(SOFIA), mark(MATEO, { startsAt: "18:00" })];
    const client = clientWith((_name, args) => {
      const { p_marks } = args as { p_marks: Array<{ id: string }> };
      return {
        data: p_marks.map(({ id }) => ({ markId: id, outcome: "applied", reason: null, status: "present", markedAt, markedBy: "Laura" })),
        error: null,
      };
    });
    const results = await saveMarks(client, USER, { sentAt, marks: [first, second] });
    expect(client.rpc).toHaveBeenCalledTimes(2);
    expect(client.rpc).toHaveBeenCalledWith("save_attendance", {
      p_group_id: item.groupId,
      p_class_date: item.date,
      p_starts_at: "16:00",
      p_marks: [{ id: first.id, athlete_id: SOFIA, status: "present", marked_at: first.markedAt }],
      p_sent_at: sentAt,
    });
    expect(results.map(({ id, outcome }) => [id, outcome])).toEqual([[first.id, "applied"], [second.id, "applied"]]);
  });

  it("never saves the marks of another account of the device", async () => {
    const client = clientWith(() => ({ data: [], error: null }));
    const foreign = mark(SOFIA, { userId: MATEO });
    expect(await saveMarks(client, USER, { sentAt, marks: [foreign] })).toEqual([{ id: foreign.id, outcome: "other_user" }]);
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it.each([
    ["42501", { outcome: "rejected", reason: "forbidden" }],
    ["P0002", { outcome: "rejected", reason: "no_class" }],
    ["23514", { outcome: "rejected", reason: "out_of_window" }],
    ["57014", { outcome: "retry" }],
  ])("error %s", async (code, expected) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const sent = mark(SOFIA);
    const client = clientWith(() => ({ data: null, error: { code } }));
    expect(await saveMarks(client, USER, { sentAt, marks: [sent] })).toEqual([{ id: sent.id, ...expected }]);
  });
});

describe("reads", () => {
  it("throws so the screen shows its load error", async () => {
    const client = clientWith(() => ({ data: null, error: { code: "42501" } }));
    await expect(loadBoard(client, { from: item.date, to: item.date })).rejects.toThrow("attendance_board: 42501");
  });

  it("falls back to seven days when the setting is missing", async () => {
    const settings = (value: unknown) =>
      ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: value, error: null }) }) }) }) }) as unknown as Client;
    expect(await loadCoachDays(settings(null))).toBe(7);
    expect(await loadCoachDays(settings({ value: 3 }))).toBe(3);
  });
});
