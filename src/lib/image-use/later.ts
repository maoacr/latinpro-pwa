/*
 * "Responder después" (ADR-0040): her guardian may not be with her. It is not an answer, so it stays
 * in this device and nobody is asked again until the next login or the next day.
 */

export const IMAGE_LATER_COOKIE = "lp-fotos-despues";

export const IMAGE_LATER_OPTIONS = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 24 * 60 * 60,
} as const;

/** The cookie holds who postponed it: two sisters can share a phone. */
export const isPostponed = (cookie: string | undefined, userId: string) => cookie === userId;
