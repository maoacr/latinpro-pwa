import { describe, expect, it } from "vitest";

import { clientIpFrom } from "./client-ip";

describe("clientIpFrom (S4)", () => {
  it("takes the first address of x-forwarded-for", () => {
    expect(
      clientIpFrom(new Headers({ "x-forwarded-for": " 203.0.113.7 , 10.0.0.1" })),
    ).toBe("203.0.113.7");
  });

  it("falls back to x-real-ip", () => {
    expect(clientIpFrom(new Headers({ "x-real-ip": "2001:db8::1" }))).toBe("2001:db8::1");
  });

  it("accepts IPv4-mapped IPv6 addresses", () => {
    expect(clientIpFrom(new Headers({ "x-forwarded-for": "::ffff:127.0.0.1" }))).toBe(
      "::ffff:127.0.0.1",
    );
  });

  it("returns null when absent or not an IP address", () => {
    expect(clientIpFrom(new Headers())).toBeNull();
    expect(clientIpFrom(new Headers({ "x-forwarded-for": "unknown" }))).toBeNull();
    expect(clientIpFrom(new Headers({ "x-forwarded-for": "1.2.3.4; drop table" }))).toBeNull();
  });
});
