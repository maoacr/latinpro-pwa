// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WebPushError, generateVAPIDKeys, sendNotification } from "web-push";

import { deliveryFor, webPushDeliver } from "./web-push";

vi.mock("server-only", () => ({}));
vi.mock("web-push", async (original) => ({ ...(await original<typeof import("web-push")>()), sendNotification: vi.fn() }));

const { publicKey, privateKey } = generateVAPIDKeys();
const env = {
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: publicKey,
  VAPID_PRIVATE_KEY: privateKey,
  VAPID_SUBJECT: "avisos@example.com",
  CRON_SECRET: "a-secret-of-the-tests",
};
const device = { id: "1", endpoint: "https://fcm.googleapis.com/abc", p256dh: "key", auth: "auth" };
const message = { id: "1", title: "Clase cancelada", body: "La clase de hoy…", url: "/deportista/notificaciones" };
const options = { ttl: 60, urgent: true };

describe("deliveryFor", () => {
  it.each([
    [404, "gone"],
    [410, "gone"],
    [429, "retry"],
    [503, "retry"],
    [undefined, "retry"],
    [400, "failed"],
    [403, "failed"],
    [413, "failed"],
  ])("%s → %s", (status, delivery) => expect(deliveryFor(status)).toBe(delivery));
});

describe("webPushDeliver", () => {
  const log = vi.spyOn(console, "error");

  beforeEach(() => {
    vi.mocked(sendNotification).mockResolvedValue({ statusCode: 201, body: "", headers: {} });
    log.mockImplementation(() => {});
  });
  afterEach(() => vi.clearAllMocks());

  it("sends it signed, with its life and urgency", async () => {
    expect(await webPushDeliver(env)(device, message, options)).toBe("sent");
    expect(sendNotification).toHaveBeenCalledWith(
      { endpoint: device.endpoint, keys: { p256dh: "key", auth: "auth" } },
      JSON.stringify(message),
      expect.objectContaining({
        TTL: 60,
        urgency: "high",
        vapidDetails: { subject: "mailto:avisos@example.com", publicKey, privateKey },
      }),
    );
  });

  it("tells a gone device from a busy service, and logs only the code", async () => {
    const answer = (status: number) => new WebPushError("no", status, {}, "", device.endpoint);
    vi.mocked(sendNotification)
      .mockRejectedValueOnce(answer(410)).mockRejectedValueOnce(answer(503)).mockRejectedValueOnce(new Error("timeout"));
    const deliver = webPushDeliver(env);
    expect(await deliver(device, message, options)).toBe("gone");
    expect(await deliver(device, message, options)).toBe("retry");
    expect(await deliver(device, message, options)).toBe("retry");
    expect(log.mock.calls).toEqual([["web push: 503"], ["web push: no answer"]]);
  });

  it("never calls an address that is not of a push service", async () => {
    expect(await webPushDeliver(env)({ ...device, endpoint: "https://evil.test" }, message, options)).toBe("gone");
    expect(sendNotification).not.toHaveBeenCalled();
  });
});
