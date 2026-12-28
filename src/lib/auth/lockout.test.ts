import { describe, expect, it } from "vitest";

import {
  IP_MAX_ATTEMPTS,
  USERNAME_MAX_ATTEMPTS,
  WINDOW_MINUTES,
  lockoutConfig,
} from "./lockout-config";
import { evaluateLockout, lockoutWindowStart, type LoginAttempt } from "./lockout";

const NOW = new Date("2027-01-10T12:00:00.000Z");

/** An attempt `minutesAgo` minutes before NOW. */
function attempt(minutesAgo: number, success = false): LoginAttempt {
  return { at: new Date(NOW.getTime() - minutesAgo * 60_000), success };
}

function failures(...minutesAgo: number[]): LoginAttempt[] {
  return minutesAgo.map((m) => attempt(m));
}

/** `count` failures, the i-th one `i * stepMinutes` minutes ago (most recent first). */
function failureRun(count: number, stepMinutes = 0.25): LoginAttempt[] {
  return Array.from({ length: count }, (_, i) => attempt(i * stepMinutes));
}

describe("lockout config (S4, S5)", () => {
  it("is 5 failed attempts per username and 30 per IP in a 15 minute window", () => {
    expect(USERNAME_MAX_ATTEMPTS).toBe(5);
    expect(IP_MAX_ATTEMPTS).toBe(30);
    expect(WINDOW_MINUTES).toBe(15);
    expect(lockoutConfig).toEqual({
      usernameMaxAttempts: 5,
      ipMaxAttempts: 30,
      windowMinutes: 15,
    });
  });
});

describe("lockoutWindowStart", () => {
  it("is WINDOW_MINUTES before now", () => {
    expect(lockoutWindowStart(NOW)).toEqual(new Date("2027-01-10T11:45:00.000Z"));
    expect(
      lockoutWindowStart(NOW, { usernameMaxAttempts: 3, ipMaxAttempts: 9, windowMinutes: 30 }),
    ).toEqual(new Date("2027-01-10T11:30:00.000Z"));
  });
});

describe("evaluateLockout (S4, ADR-0007)", () => {
  it("is not locked without attempts", () => {
    expect(evaluateLockout({ usernameAttempts: [], ipAttempts: [], now: NOW })).toEqual({
      locked: false,
    });
  });

  it("is not locked with 4 recent username failures", () => {
    expect(
      evaluateLockout({ usernameAttempts: failures(0, 1, 2, 3), ipAttempts: [], now: NOW }),
    ).toEqual({ locked: false });
  });

  it("locks the username for 15 minutes after 5 failures in a row", () => {
    expect(
      evaluateLockout({ usernameAttempts: failures(0, 0, 0, 0, 0), ipAttempts: [], now: NOW }),
    ).toEqual({ locked: true, minutes: 15 });
  });

  it("reports the minutes left until the 5th most recent failure leaves the window, rounded up", () => {
    // 5th most recent failure was 10.5 minutes ago -> 4.5 minutes left -> 5.
    expect(
      evaluateLockout({
        usernameAttempts: failures(1, 2, 3, 4, 10.5),
        ipAttempts: [],
        now: NOW,
      }),
    ).toEqual({ locked: true, minutes: 5 });
  });

  it("never reports less than 1 minute while locked", () => {
    expect(
      evaluateLockout({
        usernameAttempts: failures(1, 2, 3, 4, 14.99),
        ipAttempts: [],
        now: NOW,
      }),
    ).toEqual({ locked: true, minutes: 1 });
  });

  it("ignores failures outside the window", () => {
    expect(
      evaluateLockout({
        usernameAttempts: failures(1, 2, 3, 4, 15, 16, 30),
        ipAttempts: [],
        now: NOW,
      }),
    ).toEqual({ locked: false });
  });

  it("resets the username count after a successful login", () => {
    expect(
      evaluateLockout({
        usernameAttempts: [...failures(1, 2), attempt(3, true), ...failures(4, 5, 6)],
        ipAttempts: [],
        now: NOW,
      }),
    ).toEqual({ locked: false });
  });

  it("does not lock the IP with 5 failures from it (S5: the IP limit is 30)", () => {
    expect(
      evaluateLockout({ usernameAttempts: [], ipAttempts: failures(0, 1, 2, 3, 4), now: NOW }),
    ).toEqual({ locked: false });
  });

  it("does not lock the IP with 29 failures from it", () => {
    expect(
      evaluateLockout({ usernameAttempts: [], ipAttempts: failureRun(29), now: NOW }),
    ).toEqual({ locked: false });
  });

  it("locks the IP after 30 failures from it, whatever the usernames", () => {
    // 30th most recent failure was 7.25 minutes ago -> 7.75 minutes left -> 8.
    expect(
      evaluateLockout({ usernameAttempts: [], ipAttempts: failureRun(30), now: NOW }),
    ).toEqual({ locked: true, minutes: 8 });
  });

  it("still locks the username after 5 failures while the IP is under its limit", () => {
    expect(
      evaluateLockout({
        usernameAttempts: failures(0, 0, 0, 0, 0),
        ipAttempts: failures(0, 0, 0, 0, 0),
        now: NOW,
      }),
    ).toEqual({ locked: true, minutes: 15 });
  });

  it("does not reset the IP count with a success (another account cannot unlock it)", () => {
    const run = failureRun(30);
    expect(
      evaluateLockout({
        usernameAttempts: [],
        ipAttempts: [...run.slice(0, 2), attempt(0.3, true), ...run.slice(2)],
        now: NOW,
      }),
    ).toEqual({ locked: true, minutes: 8 });
  });

  it("returns the longest remaining time when both are locked", () => {
    expect(
      evaluateLockout({
        usernameAttempts: failures(0, 1, 2, 3, 12),
        ipAttempts: failureRun(30, 0),
        now: NOW,
      }),
    ).toEqual({ locked: true, minutes: 15 });
    expect(
      evaluateLockout({
        usernameAttempts: failures(0, 1, 2, 3, 4),
        ipAttempts: failureRun(30),
        now: NOW,
      }),
    ).toEqual({ locked: true, minutes: 11 });
  });

  it("accepts ISO strings from the database and unsorted input", () => {
    expect(
      evaluateLockout({
        usernameAttempts: failures(4, 0, 3, 1, 2).map((a) => ({
          ...a,
          at: (a.at as Date).toISOString(),
        })),
        ipAttempts: [],
        now: NOW,
      }),
    ).toEqual({ locked: true, minutes: 11 });
  });

  it("uses a custom config", () => {
    const config = { usernameMaxAttempts: 2, ipMaxAttempts: 3, windowMinutes: 60 };
    expect(
      evaluateLockout({ usernameAttempts: failures(0, 30), ipAttempts: [], now: NOW, config }),
    ).toEqual({ locked: true, minutes: 30 });
    expect(
      evaluateLockout({ usernameAttempts: [], ipAttempts: failures(0, 30), now: NOW, config }),
    ).toEqual({ locked: false });
    expect(
      evaluateLockout({ usernameAttempts: [], ipAttempts: failures(0, 10, 40), now: NOW, config }),
    ).toEqual({ locked: true, minutes: 20 });
  });
});
