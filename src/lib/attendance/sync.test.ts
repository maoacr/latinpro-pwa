import { afterEach, describe, expect, it, vi } from "vitest";

import { MATEO, SOFIA, USER, athlete, makeClass, makeServer } from "@/components/attendance/testing";

import { MAX_MARKS, type Mark, applyOverlay, markKey, newMark, syncRequestSchema } from "./marks";
import { createMemoryQueue, withMemoryFallback } from "./queue";
import { SyncError, sendMarks, syncMarks } from "./sync";

const item = makeClass();
const at = (time: string) => new Date(`2026-12-30T${time}:00.000Z`);
const mark = (athleteId: string, status: Mark["status"], time = "21:00") =>
  newMark(item, { userId: USER, athleteId, status }, { now: at(time) });

const final = { status: "absent", markedAt: at("21:05").toISOString(), markedBy: "Diego Castro" } as const;

describe("queue", () => {
  it("keeps the last mark of each athlete and class", async () => {
    const queue = createMemoryQueue();
    await queue.put([mark(SOFIA, "present"), mark(MATEO, "present")]);
    const last = mark(SOFIA, "absent");
    await queue.put([last]);
    expect(await queue.all()).toHaveLength(2);
    expect(await queue.all()).toContainEqual(last);
  });

  it("does not remove a mark that took the place of the one that was sent", async () => {
    const queue = createMemoryQueue();
    const sent = mark(SOFIA, "present");
    const newer = mark(SOFIA, "absent");
    await queue.put([sent]);
    await queue.put([newer]);
    await queue.remove([sent]);
    expect(await queue.all()).toEqual([newer]);
    await queue.remove([newer]);
    expect(await queue.all()).toEqual([]);
  });

  it("goes on in memory when the browser does not allow storage", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = { all: vi.fn(), put: vi.fn(async () => Promise.reject(new Error("denied"))), remove: vi.fn() };
    const queue = withMemoryFallback(broken);
    const kept = mark(SOFIA, "present");
    await queue.put([kept]);
    expect(await queue.all()).toEqual([kept]);
    expect(broken.all).not.toHaveBeenCalled();
    log.mockRestore();
  });
});

describe("syncMarks", () => {
  it("sends what waits and empties the queue", async () => {
    const queue = createMemoryQueue();
    const server = makeServer();
    await queue.put([mark(SOFIA, "present"), mark(MATEO, "absent")]);
    const report = await syncMarks({ queue, send: server.send, now: () => at("22:00") });
    expect(report.failure).toBeNull();
    expect(report.applied).toHaveLength(2);
    expect(server.requests[0].sentAt).toBe(at("22:00").toISOString());
    expect(await queue.all()).toEqual([]);
  });

  it("does not call the server with nothing to send", async () => {
    const server = makeServer();
    await syncMarks({ queue: createMemoryQueue(), send: server.send });
    expect(server.requests).toEqual([]);
  });

  it.each(["network", "session", "server"] as const)("keeps everything after a %s failure", async (failure) => {
    const queue = createMemoryQueue();
    await queue.put([mark(SOFIA, "present")]);
    const report = await syncMarks({ queue, send: async () => Promise.reject(new SyncError(failure)) });
    expect(report.failure).toBe(failure);
    expect(await queue.all()).toHaveLength(1);
  });

  it("sends the same mark again, with the same id, until there is an answer", async () => {
    const queue = createMemoryQueue();
    const server = makeServer();
    const kept = mark(SOFIA, "present");
    await queue.put([kept]);
    // The server got it, but the answer was lost on the way.
    await syncMarks({
      queue,
      send: async (request) => {
        await server.send(request);
        throw new SyncError("network");
      },
    });
    await syncMarks({ queue, send: server.send });
    expect(server.marks().map(({ id }) => id)).toEqual([kept.id, kept.id]);
    expect(await queue.all()).toEqual([]);
  });

  it("settles each mark with its own answer", async () => {
    const queue = createMemoryQueue();
    const [late, wrong, failed, foreign] = ["a", "b", "c", "d"].map((id) => ({ ...mark(SOFIA, "present"), athleteId: id }));
    await queue.put([late, wrong, failed, foreign]);
    const report = await syncMarks({
      queue,
      send: async () => [
        { id: late.id, outcome: "superseded", final },
        { id: wrong.id, outcome: "rejected", reason: "not_in_group" },
        { id: failed.id, outcome: "retry" },
        { id: foreign.id, outcome: "other_user" },
      ],
    });
    expect(report.superseded).toEqual([{ mark: late, final }]);
    expect(report.rejected).toEqual([{ mark: wrong, reason: "not_in_group" }]);
    expect(report.failure).toBe("server");
    expect(await queue.all()).toEqual([failed, foreign]);
  });

  it("splits a long queue in requests the server accepts", async () => {
    const queue = createMemoryQueue();
    const server = makeServer();
    await queue.put(Array.from({ length: MAX_MARKS + 1 }, (_, index) => ({ ...mark(SOFIA, "present"), athleteId: String(index) })));
    await syncMarks({ queue, send: server.send });
    expect(server.requests.map(({ marks }) => marks.length)).toEqual([MAX_MARKS, 1]);
    expect(await queue.all()).toEqual([]);
  });
});

describe("sendMarks", () => {
  afterEach(() => vi.unstubAllGlobals());
  const request = { sentAt: at("22:00").toISOString(), marks: [mark(SOFIA, "present")] };
  const answer = (response: () => Response | Promise<Response>) => vi.stubGlobal("fetch", vi.fn(async () => response()));

  it("writes what the route reads", () => {
    expect(syncRequestSchema.parse(request)).toEqual(request);
  });

  it.each([
    ["network", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["session", () => new Response(null, { status: 401 })],
    ["server", () => new Response(null, { status: 500 })],
    ["server", () => new Response("<html>")],
  ] as const)("tells a %s failure apart", async (failure, response) => {
    answer(response);
    await expect(sendMarks(request)).rejects.toMatchObject({ failure });
  });
});

describe("applyOverlay", () => {
  const loaded = makeClass({
    athletes: [athlete(SOFIA, "Sofía", { status: "present", markedAt: at("21:00").toISOString(), markedBy: "Laura Pérez" })],
  });
  const key = markKey({ ...loaded, athleteId: SOFIA });
  const value = (overlay: Parameters<typeof applyOverlay>[1]) => applyOverlay([loaded], overlay)[0].athletes[0];
  const none = new Map();

  it("shows what waits on the device over everything else", () => {
    const pending = new Map([[key, mark(SOFIA, "absent", "21:30")]]);
    expect(value({ pending, finals: none })).toMatchObject({ status: "absent", markedBy: null });
  });

  it("shows the answer of the server until the page brings something newer", () => {
    expect(value({ pending: none, finals: new Map([[key, final]]) })).toMatchObject(final);
    const older = { ...final, markedAt: at("20:00").toISOString() };
    expect(value({ pending: none, finals: new Map([[key, older]]) })).toMatchObject({ status: "present" });
  });
});
