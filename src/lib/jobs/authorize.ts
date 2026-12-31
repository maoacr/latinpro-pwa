import { timingSafeEqual } from "node:crypto";

/** The routes of the scheduled jobs take only the shared secret, compared in constant time (ADR-0028). */
export function hasJobSecret(request: Request, secret: string): boolean {
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
