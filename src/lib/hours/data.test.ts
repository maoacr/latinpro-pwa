import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { cancelGroupClass, loadCoachWeek, saveException, saveWeeklyHours, scheduleMakeup, toChangeResult } from "./data";
import { CHANGE_FORBIDDEN } from "./hours";

type Client = Parameters<typeof saveException>[0];

function clientWith(data: unknown) {
  const rpc = vi.fn(async () => ({ data, error: null }));
  return { client: { rpc } as unknown as Client, rpc };
}

beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

describe("toChangeResult", () => {
  const answer = (data: unknown) => toChangeResult("x", { data, error: null });

  it("passes on what a change would affect, whatever the function left out", () => {
    expect(answer({ status: "confirm", groupClasses: [{ name: "Nivel 2", count: 3 }] })).toEqual({
      status: "confirm",
      affected: { classes: [], groupClasses: [{ name: "Nivel 2", count: 3 }], groups: [] },
    });
  });

  it("explains the refusals, and only logs the code of an error", () => {
    expect(answer({ status: "saved" })).toEqual({ status: "saved" });
    expect(answer({ status: "closed" })).toEqual({ status: "error", message: "La academia no abre a esa hora. Elige otra." });
    expect(toChangeResult("x", { data: null, error: { code: "42501" } })).toEqual({ status: "error", message: CHANGE_FORBIDDEN });
    expect(toChangeResult("x", { data: null, error: { code: "23514" } })).toEqual({ status: "error" });
    expect(console.error).toHaveBeenCalledExactlyOnceWith("x: 23514");
  });
});

describe("loadCoachWeek (L81)", () => {
  const row = (coach_id: string | null, starts_at: string) => ({ coach_id, weekday: 1, starts_at, ends_at: "12:00:00" });
  /** A client that only knows the usual weeks and who takes no personalized classes. */
  const weeks = (rows: ReturnType<typeof row>[], out: string[] = []) => {
    const of = (id: string | null) => Promise.resolve({ data: rows.filter(({ coach_id }) => coach_id === id), error: null });
    const byOwner = { eq: (_: string, id: string) => of(id), is: () => of(null) };
    const byId = { eq: (_: string, id: string) => ({ maybeSingle: async () => ({ data: out.includes(id) ? { id } : null, error: null }) }) };
    return { from: (table: string) => ({ select: () => (table === "weekly_hours" ? byOwner : byId) }) } as unknown as Client;
  };
  const slot = (startsAt: string) => ({ weekday: 1, startsAt, endsAt: "12:00" });

  it("has the hours of the academy, her own, or none", async () => {
    const academy = row(null, "08:00:00");
    expect(await loadCoachWeek(weeks([academy]), "c")).toEqual({ source: "academy", hours: [slot("08:00")] });
    expect(await loadCoachWeek(weeks([academy, row("c", "10:00:00")]), "c")).toEqual({ source: "own", hours: [slot("10:00")] });
    expect(await loadCoachWeek(weeks([academy], ["c"]), "c")).toEqual({ source: "none", hours: [] });
  });
});

describe("changes of the hours", () => {
  it("saves the week of the academy with a null coach", async () => {
    const { client, rpc } = clientWith({ status: "saved" });
    await saveWeeklyHours(client, null, [{ weekday: 1, startsAt: "08:00", endsAt: "12:00" }], null);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("save_weekly_hours", {
      p_coach_id: null,
      p_hours: [{ weekday: 1, starts_at: "08:00", ends_at: "12:00" }],
      p_confirmed: undefined,
    });
  });

  it("makes a coach follow the academy with null hours, and takes her out with none", async () => {
    const { client, rpc } = clientWith({ status: "saved" });
    await saveWeeklyHours(client, "c", null, null);
    expect(rpc).toHaveBeenLastCalledWith("save_weekly_hours", { p_coach_id: "c", p_hours: null, p_confirmed: undefined });
    await saveWeeklyHours(client, "c", [], null);
    expect(rpc).toHaveBeenLastCalledWith("save_weekly_hours", { p_coach_id: "c", p_hours: [], p_confirmed: undefined });
  });

  it("closes a day with what the admin confirmed and decided about the make-ups", async () => {
    const { client, rpc } = clientWith({ status: "saved" });
    const day = { kind: "closed", fromDate: "2027-01-11", toDate: "2027-01-11", startsAt: null, endsAt: null, reason: "Festivo" } as const;
    await saveException(client, null, day, { classIds: ["c"], makeup: false });
    expect(rpc).toHaveBeenCalledWith(
      "save_hours_exception",
      expect.objectContaining({ p_from: "2027-01-11", p_starts_at: undefined, p_makeup: false, p_confirmed: ["c"] }),
    );
  });

  it("cancels a class of a group and sets the date of its make-up", async () => {
    const { client, rpc } = clientWith({ status: "saved" });
    await cancelGroupClass(client, "g", { date: "2027-01-08", startsAt: "16:00", reason: "Evento", makeup: true });
    await scheduleMakeup(client, "x", { makeup: true, date: "2027-01-09", startsAt: "10:00" }, null);
    expect(rpc).toHaveBeenNthCalledWith(1, "cancel_group_class", {
      p_group_id: "g",
      p_class_date: "2027-01-08",
      p_starts_at: "16:00",
      p_reason: "Evento",
      p_makeup: true,
    });
    expect(rpc).toHaveBeenNthCalledWith(2, "schedule_makeup", {
      p_id: "x",
      p_makeup: true,
      p_date: "2027-01-09",
      p_starts_at: "10:00",
      p_confirmed: undefined,
    });
  });
});
