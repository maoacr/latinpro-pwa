import { z } from "zod";

const ip = z.union([z.ipv4(), z.ipv6()]);

/**
 * Client IP for the per-IP lockout (ADR-0007): first `x-forwarded-for` entry (set
 * by the hosting proxy), else `x-real-ip`. Returns null when missing or not an IP
 * address, so the value is always safe for the `inet` column.
 */
export function clientIpFrom(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const candidate = forwarded || headers.get("x-real-ip")?.trim();
  if (!candidate) return null;
  return ip.safeParse(candidate).success ? candidate : null;
}
