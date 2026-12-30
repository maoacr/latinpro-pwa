import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createPushDevice, silenceDevice } from "./device";

/*
 * The phone and its notices, with a browser made of what the store asks it: who gets them, when
 * she is asked, and that nobody else does on the same phone.
 */

const KEY = "BAEC"; // Bytes 4, 1, 2.
const SOFIA = "sofia";
const LAURA = "laura";
const ENDPOINT = "https://fcm.googleapis.com/abc";

function fakeBrowser({ permission = "default" as NotificationPermission, answer = "granted" as NotificationPermission } = {}) {
  let current: PushSubscription | null = null;
  const unsubscribe = vi.fn(async () => {
    current = null;
    return true;
  });
  const make = (key: number[]) =>
    ({
      endpoint: ENDPOINT,
      options: { applicationServerKey: Uint8Array.from(key).buffer },
      toJSON: () => ({ endpoint: ENDPOINT, keys: { p256dh: "k", auth: "a" } }),
      unsubscribe,
    }) as unknown as PushSubscription;
  const pushManager = {
    getSubscription: async () => current,
    subscribe: vi.fn(async ({ applicationServerKey }: { applicationServerKey: Uint8Array }) => (current = make([...applicationServerKey]))),
  };
  const registration = { pushManager };
  const notification = {
    permission,
    requestPermission: vi.fn(async () => (notification.permission = answer)),
  };
  vi.stubGlobal("Notification", notification);
  vi.stubGlobal("PushManager", class {});
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { register: vi.fn(async () => registration), ready: Promise.resolve(registration), getRegistration: async () => registration },
  });
  return { notification, pushManager, unsubscribe, hasSubscription: () => current !== null, setSubscription: (key: number[]) => (current = make(key)) };
}

function userAgent(value: string, touch = 5) {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(value);
  Object.defineProperty(navigator, "maxTouchPoints", { configurable: true, value: touch });
}
const standalone = (matches: boolean) => vi.stubGlobal("matchMedia", () => ({ matches }));

const saved = () => vi.fn(async () => ({ status: "saved" as const }));

describe("phone notices", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    standalone(false);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    Reflect.deleteProperty(navigator, "serviceWorker");
    Reflect.deleteProperty(navigator, "maxTouchPoints");
  });

  it("turns on: asks, subscribes and saves the device for her", async () => {
    const browser = fakeBrowser();
    const device = createPushDevice(KEY);
    const save = saved();
    await device.check(SOFIA);
    expect(device.getState()).toBe("off");
    expect(await device.turnOn(SOFIA, save)).toBe("on");
    expect(device.getState()).toBe("on");
    expect(browser.pushManager.subscribe).toHaveBeenCalledWith({ userVisibleOnly: true, applicationServerKey: new Uint8Array([4, 1, 2]) });
    expect(save).toHaveBeenCalledWith({ endpoint: ENDPOINT, keys: { p256dh: "k", auth: "a" } });
  });

  it.each([
    ["denied", "denied", "denied"],
    ["default", "dismissed", "off"],
  ] as const)("does not subscribe when the answer is %s", async (answer, result, state) => {
    const browser = fakeBrowser({ answer });
    const device = createPushDevice(KEY);
    expect(await device.turnOn(SOFIA, saved())).toBe(result);
    expect(device.getState()).toBe(state);
    expect(browser.pushManager.subscribe).not.toHaveBeenCalled();
  });

  it("is not on until the server has the device", async () => {
    fakeBrowser();
    const device = createPushDevice(KEY);
    expect(await device.turnOn(SOFIA, async () => ({ status: "error" }))).toBe("error");
    await device.check(SOFIA);
    expect(device.getState()).toBe("off");
  });

  it("turns off here and in the server", async () => {
    const browser = fakeBrowser();
    const device = createPushDevice(KEY);
    await device.turnOn(SOFIA, saved());
    const remove = vi.fn(async () => ({ status: "saved" as const }));
    expect(await device.turnOff(remove)).toBe(true);
    expect(device.getState()).toBe("off");
    expect(browser.hasSubscription()).toBe(false);
    expect(remove).toHaveBeenCalledWith(ENDPOINT);
  });

  it("stops on the login screen and comes back only for who turned them on", async () => {
    const browser = fakeBrowser();
    const device = createPushDevice(KEY);
    await device.turnOn(SOFIA, saved());

    await silenceDevice();
    expect(browser.hasSubscription()).toBe(false);

    const forLaura = saved();
    await device.resume(LAURA, forLaura);
    expect(forLaura).not.toHaveBeenCalled();
    expect(browser.hasSubscription()).toBe(false);
    expect(device.getState()).toBe("off");

    const forSofia = saved();
    await device.resume(SOFIA, forSofia);
    expect(forSofia).toHaveBeenCalledOnce();
    expect(device.getState()).toBe("on");
    expect(browser.notification.requestPermission).toHaveBeenCalledOnce();
  });

  it("confirms the device once per visit", async () => {
    fakeBrowser();
    const device = createPushDevice(KEY);
    await device.turnOn(SOFIA, saved());
    sessionStorage.clear();
    const save = saved();
    await device.resume(SOFIA, save);
    await device.resume(SOFIA, save);
    expect(save).toHaveBeenCalledOnce();
  });

  it("subscribes again when the key of the server changed", async () => {
    const browser = fakeBrowser({ permission: "granted" });
    browser.setSubscription([9, 9, 9]);
    const device = createPushDevice(KEY);
    expect(await device.turnOn(SOFIA, saved())).toBe("on");
    expect(browser.unsubscribe).toHaveBeenCalled();
    expect(browser.pushManager.subscribe).toHaveBeenCalled();
  });

  describe("what this device can do", () => {
    const stateOf = async (key: string | undefined = KEY) => {
      const device = createPushDevice(key);
      await device.check(SOFIA);
      return device.getState();
    };
    const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1";
    const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15";

    it("nothing without the keys of the server", async () => {
      fakeBrowser();
      expect(await stateOf("")).toBe("unavailable");
    });

    it("knows when it was refused", async () => {
      fakeBrowser({ permission: "denied" });
      expect(await stateOf()).toBe("denied");
    });

    it.each([
      ["an iPhone in Safari", IPHONE, 5, false, "install"],
      ["an iPad, which says it is a Mac", MAC, 5, false, "install"],
      ["an old iPhone with the app installed", IPHONE, 5, true, "unsupported"],
      ["a Mac without push", MAC, 0, false, "unsupported"],
    ])("%s", async (_, agent, touch, installed, state) => {
      userAgent(agent, touch);
      standalone(installed);
      expect(await stateOf()).toBe(state);
    });
  });
});
