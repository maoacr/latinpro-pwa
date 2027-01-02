import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { LineEvents } from "./line";
import { AWAY_MS, LOOK_EVERY_MS, type Live, MAX_FAILURES, TOGETHER_MS, keepLive } from "./live";

let on: LineEvents;
let live: Live;
let inDatabase: string | null;
const close = vi.fn();
const openLine = vi.fn((events: LineEvents) => {
  on = events;
  return close;
});
const refresh = vi.fn();
const readMark = vi.fn(async () => inDatabase);

const see = (state: "visible" | "hidden") => {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
  document.dispatchEvent(new Event("visibilitychange"));
};
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const start = () => (live = keepLive({ openLine, readMark, shownMark: () => "0 ", refresh }));

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  inDatabase = "0 ";
});
afterEach(() => {
  live.stop();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("keepLive, in sight", () => {
  it("brings the screen once for several signals of one change", async () => {
    start();
    on.ready();
    on.signal();
    await pass(TOGETHER_MS - 1);
    on.signal();
    await pass(TOGETHER_MS);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("when it connects, looks for what came before, and leaves a screen that is right alone", async () => {
    start();
    on.ready();
    await pass(TOGETHER_MS);
    expect(readMark).toHaveBeenCalledOnce();
    expect(refresh).not.toHaveBeenCalled();

    // The connection was lost for a moment, and something happened meanwhile.
    on.lost();
    inDatabase = "1 abc";
    on.ready();
    await pass(TOGETHER_MS);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("connected, it asks for nothing more", async () => {
    start();
    on.ready();
    await pass(LOOK_EVERY_MS * 3);
    expect(readMark).toHaveBeenCalledOnce();
  });

  it("without a channel it looks every minute, and tries the channel again", async () => {
    start();
    for (let failure = 0; failure < MAX_FAILURES; failure++) on.lost();
    expect(close).toHaveBeenCalledOnce();
    expect(openLine).toHaveBeenCalledOnce();
    inDatabase = "1 abc";
    await pass(LOOK_EVERY_MS + TOGETHER_MS);
    expect(refresh).toHaveBeenCalledOnce();
    expect(openLine).toHaveBeenCalledTimes(2);
  });

  it("without an answer it does not touch the screen", async () => {
    start();
    readMark.mockRejectedValueOnce(new Error("no signal"));
    live.look();
    inDatabase = null;
    live.look();
    await pass(TOGETHER_MS);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("looks when the phone shows a notice", async () => {
    start();
    inDatabase = "1 abc";
    live.look();
    await pass(TOGETHER_MS);
    expect(refresh).toHaveBeenCalledOnce();
  });
});

describe("keepLive, out of sight", () => {
  it("lets go of the connection, and brings the screen when she is back, whatever changed", async () => {
    start();
    on.ready();
    see("hidden");
    await pass(AWAY_MS);
    expect(close).toHaveBeenCalledOnce();
    await pass(LOOK_EVERY_MS * 2);
    expect(refresh).not.toHaveBeenCalled();

    see("visible");
    await pass(TOGETHER_MS);
    expect(refresh).toHaveBeenCalledOnce();
    expect(openLine).toHaveBeenCalledTimes(2);
  });

  it("does nothing when she comes right back", async () => {
    start();
    on.ready();
    see("hidden");
    await pass(AWAY_MS - 1);
    see("visible");
    await pass(TOGETHER_MS + AWAY_MS);
    expect(close).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
    expect(openLine).toHaveBeenCalledOnce();
  });

  it("trusts the clock where the phone stopped the timers", async () => {
    start();
    on.ready();
    see("hidden");
    vi.setSystemTime(Date.now() + AWAY_MS);
    see("visible");
    await pass(TOGETHER_MS);
    expect(close).toHaveBeenCalledOnce();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("back without signal, the screen stays as it was", async () => {
    start();
    see("hidden");
    await pass(AWAY_MS);
    inDatabase = null;
    see("visible");
    await pass(TOGETHER_MS);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("opened out of sight, it waits to be seen", async () => {
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    start();
    expect(openLine).not.toHaveBeenCalled();
    see("visible");
    expect(openLine).toHaveBeenCalledOnce();
  });
});

it("stops everything", async () => {
  start();
  on.signal();
  live.stop();
  see("hidden");
  see("visible");
  await pass(LOOK_EVERY_MS);
  expect(close).toHaveBeenCalledOnce();
  expect(openLine).toHaveBeenCalledOnce();
  expect(refresh).not.toHaveBeenCalled();
});
