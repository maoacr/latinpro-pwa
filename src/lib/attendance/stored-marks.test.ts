import { afterEach, describe, expect, it, vi } from "vitest";

import { type Mark, syncRequestSchema } from "./marks";
import { MARK_VERSION, fromStored, toStored } from "./stored-marks";

const IDS = {
  id: "0b1f2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
  userId: "1b1f2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
  groupId: "2b1f2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
  athleteId: "3b1f2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
};
const MARK: Mark = { ...IDS, date: "2026-12-30", startsAt: "16:00", status: "present", markedAt: "2026-12-30T21:05:00.000Z" };

/** What phones have written, by version. Never change one that was published: add the next. */
const KEPT_EXAMPLES: Record<number, readonly unknown[]> = {
  1: [
    // Before marks said their version.
    { ...IDS, date: "2026-12-30", startsAt: "16:00", status: "present", markedAt: "2026-12-30T21:05:00.000Z" },
    { v: 1, ...IDS, date: "2026-12-30", startsAt: "16:00", status: "present", markedAt: "2026-12-30T21:05:00.000Z" },
  ],
};

describe("marks kept on a device by an earlier version of the app", () => {
  it("has an example of each version", () => {
    expect(Object.keys(KEPT_EXAMPLES).map(Number)).toEqual(Array.from({ length: MARK_VERSION }, (_, index) => index + 1));
  });

  it("writes the version it says it writes", () => {
    expect(Object.keys(toStored(MARK)).sort()).toEqual(Object.keys(KEPT_EXAMPLES[MARK_VERSION].at(-1) as object).sort());
  });

  it.each(Object.entries(KEPT_EXAMPLES))("still reads the marks of version %s", (_, examples) => {
    for (const example of examples) expect(fromStored(example)).toEqual(MARK);
  });

  it("the server still takes them as an earlier page sends them", () => {
    for (const marks of Object.values(KEPT_EXAMPLES)) {
      const { success } = syncRequestSchema.safeParse({ sentAt: "2026-12-30T22:00:00.000Z", marks });
      expect(success).toBe(true);
    }
  });
});

describe("what this version cannot read", () => {
  it("leaves alone a mark of a later version, or something else", () => {
    expect(fromStored({ ...toStored(MARK), v: MARK_VERSION + 1 })).toBeNull();
    expect(fromStored({ ...toStored(MARK), status: "late" })).toBeNull();
    expect(fromStored(null)).toBeNull();
  });
});

describe("the queue on disk", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("skips what it cannot read and does not delete it", async () => {
    const disk = new Map<string, unknown>([["later", { ...toStored(MARK), v: 99 }]]);
    stubIndexedDb(disk);
    const { createIndexedDbQueue } = await import("./queue");
    const queue = createIndexedDbQueue();
    await queue.put([MARK]);
    expect([...disk.values()]).toContainEqual(toStored(MARK));
    expect(await queue.all()).toEqual([MARK]);
    await queue.remove([MARK]);
    expect([...disk.keys()]).toEqual(["later"]);
  });
});

/** The little of IndexedDB the queue uses, over a Map. */
function stubIndexedDb(disk: Map<string, unknown>) {
  const answer = (result: unknown) => {
    const request = { result, onsuccess: null as null | (() => void) };
    queueMicrotask(() => request.onsuccess?.());
    return request;
  };
  const store = {
    getAll: () => answer([...disk.values()]),
    get: (key: string) => answer(disk.get(key)),
    put: (value: unknown, key: string) => void disk.set(key, value),
    delete: (key: string) => void disk.delete(key),
  };
  const database = {
    close: () => {},
    transaction: () => {
      const tx = { objectStore: () => store, oncomplete: null as null | (() => void) };
      setTimeout(() => tx.oncomplete?.(), 0);
      return tx;
    },
  };
  vi.stubGlobal("indexedDB", { open: () => answer(database) });
}
