import { describe, expect, it } from "vitest";

import { deviceSchema, isPushEndpoint } from "./devices";

describe("isPushEndpoint", () => {
  it.each([
    "https://fcm.googleapis.com/fcm/send/abc",
    "https://web.push.apple.com/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://wns2-by3p.notify.windows.com/w/?token=abc",
  ])("accepts %s", (endpoint) => expect(isPushEndpoint(endpoint)).toBe(true));

  it.each([
    "http://fcm.googleapis.com/abc",
    "https://fcm.googleapis.com:8443/abc",
    "https://user:pass@fcm.googleapis.com/abc",
    "https://fcm.googleapis.com.evil.test/abc",
    "https://evilpush.apple.com.test/abc",
    "https://evil-fcm.googleapis.com/abc",
    "https://169.254.169.254/latest",
    "https://localhost/abc",
    "not an address",
  ])("refuses %s", (endpoint) => expect(isPushEndpoint(endpoint)).toBe(false));
});

describe("deviceSchema", () => {
  const device = { endpoint: "https://fcm.googleapis.com/abc", keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } };

  it("accepts what the browser gives", () => {
    expect(deviceSchema.safeParse({ ...device, expirationTime: null }).data).toEqual(device);
  });

  it.each([
    { ...device, endpoint: "https://evil.test/abc" },
    { ...device, keys: { ...device.keys, p256dh: "short" } },
    { ...device, keys: { ...device.keys, auth: "<script>".repeat(3) } },
    null,
  ])("refuses anything else", (value) => expect(deviceSchema.safeParse(value).success).toBe(false));
});
