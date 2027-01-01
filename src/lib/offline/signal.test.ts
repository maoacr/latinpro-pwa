import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { hasSignal, waitForSignal } from "./signal";

let online: boolean;
const answer = vi.fn(async () => new Response(null, { status: 200 }));

beforeEach(() => {
  online = true;
  vi.useFakeTimers();
  vi.stubGlobal("fetch", answer);
  vi.spyOn(navigator, "onLine", "get").mockImplementation(() => online);
  answer.mockReset().mockResolvedValue(new Response(null, { status: 200 }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("hasSignal", () => {
  it("asks the app and not the phone: a network that answers nothing is no signal", async () => {
    expect(await hasSignal()).toBe(true);
    answer.mockRejectedValue(new TypeError("Failed to fetch"));
    expect(await hasSignal()).toBe(false);
    answer.mockResolvedValue(new Response(null, { status: 503 }));
    expect(await hasSignal()).toBe(false);
  });

  it("does not even ask without a network", async () => {
    online = false;
    expect(await hasSignal()).toBe(false);
    expect(answer).not.toHaveBeenCalled();
  });
});

describe("waitForSignal", () => {
  it("tries again by itself and ends the first time the app answers", async () => {
    answer.mockRejectedValue(new TypeError("Failed to fetch"));
    const onReturn = vi.fn();
    const onSilence = vi.fn();
    waitForSignal({ onReturn, onSilence });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(onSilence).toHaveBeenCalledTimes(2);
    answer.mockResolvedValue(new Response(null, { status: 200 }));
    await vi.advanceTimersByTimeAsync(10_000);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(onReturn).toHaveBeenCalledTimes(1);
    expect(answer).toHaveBeenCalledTimes(3);
  });

  it("tries as soon as the phone finds a network", async () => {
    online = false;
    const onReturn = vi.fn();
    waitForSignal({ onReturn });
    await vi.advanceTimersByTimeAsync(100);
    expect(onReturn).not.toHaveBeenCalled();
    online = true;
    window.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(0);
    expect(onReturn).toHaveBeenCalledTimes(1);
  });

  it("stops when told", async () => {
    const onReturn = vi.fn();
    waitForSignal({ onReturn })();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(onReturn).not.toHaveBeenCalled();
  });
});
