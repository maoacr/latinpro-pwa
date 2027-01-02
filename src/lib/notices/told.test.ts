import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { subscribeToTold, tell, toldUntil } from "./told";

const FIRST = "2027-01-02T10:00:00.1+00:00";
const SECOND = "2027-01-02T10:00:00.12+00:00";

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

it("remembers the last one, and never goes back", () => {
  const listener = vi.fn();
  const stop = subscribeToTold(listener);
  tell("ana", SECOND);
  tell("ana", FIRST);
  expect(toldUntil("ana")).toBe(SECOND);
  expect(listener).toHaveBeenCalledOnce();
  stop();
});

it("is only of the last person who used the app here", () => {
  tell("bea", FIRST);
  expect(toldUntil("carla")).toBe("");
  tell("carla", FIRST);
  expect(toldUntil("bea")).toBe("");
});

it("lasts as long as the page without storage", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("refused");
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("refused");
  });
  tell("diana", FIRST);
  expect(toldUntil("diana")).toBe(FIRST);
});
