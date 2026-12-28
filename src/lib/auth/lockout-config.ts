/**
 * Login lockout values (ADR-0007). They live here, in one module, until the admin
 * settings table exists (ADR-0036: business values become settings).
 *
 * The same limit applies per username and per IP: MAX_ATTEMPTS failed attempts
 * within WINDOW_MINUTES lock further attempts until the oldest of them leaves the
 * window.
 */
export const MAX_ATTEMPTS = 5;
export const WINDOW_MINUTES = 15;

export type LockoutConfig = {
  maxAttempts: number;
  windowMinutes: number;
};

export const lockoutConfig: LockoutConfig = {
  maxAttempts: MAX_ATTEMPTS,
  windowMinutes: WINDOW_MINUTES,
};
