/**
 * Login lockout values (ADR-0007; owner decision S5). They live here, in one module,
 * until the admin settings table exists (ADR-0036: business values become settings).
 *
 * - Per username: USERNAME_MAX_ATTEMPTS failed attempts within WINDOW_MINUTES.
 * - Per IP: IP_MAX_ATTEMPTS failed attempts within WINDOW_MINUTES (higher, so several
 *   people behind one shared IP do not lock each other out).
 *
 * Reaching a limit locks further attempts until the oldest counted failure leaves
 * the window.
 */
export const USERNAME_MAX_ATTEMPTS = 5;
export const IP_MAX_ATTEMPTS = 30;
export const WINDOW_MINUTES = 15;

export type LockoutConfig = {
  usernameMaxAttempts: number;
  ipMaxAttempts: number;
  windowMinutes: number;
};

export const lockoutConfig: LockoutConfig = {
  usernameMaxAttempts: USERNAME_MAX_ATTEMPTS,
  ipMaxAttempts: IP_MAX_ATTEMPTS,
  windowMinutes: WINDOW_MINUTES,
};
