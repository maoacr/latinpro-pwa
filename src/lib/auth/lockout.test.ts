import { describe, expect, it } from "vitest";

import { MAX_ATTEMPTS, WINDOW_MINUTES, lockoutConfig } from "./lockout-config";
import { evaluateLockout, lockoutWindowStart, type LoginAttempt } from "./lockout";

const NOW = new Date("2027-01-10T12:00:00.000Z");

/** An attempt `minutesAgo` minutes before NOW. */
function attempt(minutesAgo: number, success = false): LoginAttempt {
  return { at: new Date(NOW.getTime() - minutesAgo * 60_000), success };
}

function failures(...minutesAgo: number[]): LoginAttempt[] {
  return minutesAgo.map((m) => attempt(m));
}

describe("lockout config (S4)", () => {
  it("defaults to 5 failed attempts in a 15 minute window", () => {
    expect(MAX_ATTEMPTS).toBe(5);
    expect(WINDOW_MINUTES).toBe(15);
    expect(lockoutConfig).toEqual({ maxAttempts: 5, windowMinutes: 15 });
  });
});

describe("lockoutWindowStart", () => {
  it("is WINDOW_MINUTES before now", () => {
    expect(lockoutWindowStart(NOW)).toEqual(new Date("2027-01-10T11:45:00.000Z"));
    expect(
      lockoutWindowStart(NOW, { maxAttempts: 3, windowMinutes: 30 }),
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

  it("locks the IP after 5 failures from it, whatever the usernames", () => {
    expect(
      evaluateLockout({ usernameAttempts: [], ipAttempts: failures(0, 1, 2, 3, 4), now: NOW }),
    ).toEqual({ locked: true, minutes: 11 });
  });

  it("does not reset the IP count with a success (another account cannot unlock it)", () => {
    expect(
      evaluateLockout({
        usernameAttempts: [],
        ipAttempts: [...failures(0, 1), attempt(1.5, true), ...failures(2, 3, 4)],
        now: NOW,
      }),
    ).toEqual({ locked: true, minutes: 11 });
  });

  it("returns the longest remaining time when both are locked", () => {
    expect(
      evaluateLockout({
        usernameAttempts: failures(0, 1, 2, 3, 12),
        ipAttempts: failures(0, 0, 0, 0, 1),
        now: NOW,
      }),
    ).toEqual({ locked: true, minutes: 14 });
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
    const config = { maxAttempts: 2, windowMinutes: 60 };
    expect(
      evaluateLockout({ usernameAttempts: failures(0, 30), ipAttempts: [], now: NOW, config }),
    ).toEqual({ locked: true, minutes: 30 });
  });
});
