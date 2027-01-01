import { type LockoutConfig, lockoutConfig } from "./lockout-config";

/**
 * Lockout policy (ADR-0007, ADR-0015). Pure: callers pass the recent attempts read
 * from `login_attempts` and the current time.
 *
 * - Per username: failures inside the window that came after the last successful
 *   login of that username.
 * - Per IP: failures inside the window, whatever the username. A success does not
 *   reset it, so logging into one's own account cannot unlock a guessing IP.
 *
 * Locked while there are `usernameMaxAttempts` (username) or `ipMaxAttempts` (IP) or
 * more such failures. The lock lasts until the limit-th most recent failure leaves the
 * window. Attempts made while locked are recorded as failures too, so retrying keeps
 * the lock.
 *
 * The admin sees the same rule through `locked_usernames()` and `locked_networks()` of the
 * database (L97): a change here goes there too.
 */

export type LoginAttempt = {
  at: Date | string;
  success: boolean;
};

export type LockoutDecision = { locked: false } | { locked: true; minutes: number };

export type LockoutInput = {
  usernameAttempts: readonly LoginAttempt[];
  ipAttempts: readonly LoginAttempt[];
  now: Date;
  config?: LockoutConfig;
};

const MINUTE_MS = 60_000;

/** Oldest instant that still counts for the lockout. */
export function lockoutWindowStart(now: Date, config: LockoutConfig = lockoutConfig): Date {
  return new Date(now.getTime() - config.windowMinutes * MINUTE_MS);
}

function toTimes(attempts: readonly LoginAttempt[], windowStart: number) {
  return attempts
    .map((attempt) => ({ time: new Date(attempt.at).getTime(), success: attempt.success }))
    .filter((attempt) => attempt.time > windowStart)
    .sort((a, b) => b.time - a.time);
}

/** Milliseconds the given failures (most recent first) keep the lock, or 0. */
function lockRemainingMs(
  failureTimes: number[],
  maxAttempts: number,
  now: number,
  config: LockoutConfig,
): number {
  if (failureTimes.length < maxAttempts) return 0;
  const unlockAt = failureTimes[maxAttempts - 1] + config.windowMinutes * MINUTE_MS;
  return Math.max(0, unlockAt - now);
}

export function evaluateLockout({
  usernameAttempts,
  ipAttempts,
  now,
  config = lockoutConfig,
}: LockoutInput): LockoutDecision {
  const nowMs = now.getTime();
  const windowStart = lockoutWindowStart(now, config).getTime();

  const byUsername = toTimes(usernameAttempts, windowStart);
  const lastSuccess = byUsername.findIndex((attempt) => attempt.success);
  const usernameFailures = (lastSuccess === -1 ? byUsername : byUsername.slice(0, lastSuccess))
    .filter((attempt) => !attempt.success)
    .map((attempt) => attempt.time);

  const ipFailures = toTimes(ipAttempts, windowStart)
    .filter((attempt) => !attempt.success)
    .map((attempt) => attempt.time);

  const remaining = Math.max(
    lockRemainingMs(usernameFailures, config.usernameMaxAttempts, nowMs, config),
    lockRemainingMs(ipFailures, config.ipMaxAttempts, nowMs, config),
  );
  if (remaining <= 0) return { locked: false };
  return { locked: true, minutes: Math.max(1, Math.ceil(remaining / MINUTE_MS)) };
}
