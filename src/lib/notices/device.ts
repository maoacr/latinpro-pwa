import type { NoticeActionResult } from "@/app/notificaciones/actions";

/*
 * This phone and its notices, in the browser (ADR-0039). A store outside React: the switch,
 * the note of "Inicio" and the first login show the same device.
 *
 * The permission of the browser belongs to the phone and not to a person. On a phone two
 * people use, only who turned the notices on gets them back by signing in again; the login
 * screen turns them off, so nobody reads them after she leaves.
 */

export type DeviceState =
  /** Not known yet: the server and the first paint. */
  | "checking"
  /** This site has no keys to send with (previews). */
  | "unavailable"
  /** This browser cannot take notices. */
  | "unsupported"
  /** iPhone or iPad: only from the home screen icon. */
  | "install"
  /** She said no, or it is off in the phone: only the browser can undo it. */
  | "denied"
  | "off"
  | "on";

export type TurnOnResult = "on" | "denied" | "dismissed" | "error";

type SaveDevice = (device: PushSubscriptionJSON) => Promise<NoticeActionResult>;
type RemoveDevice = (endpoint: string) => Promise<NoticeActionResult>;

const WORKER = "/sw.js";
/** Whose notices this device takes. */
const OWNER_KEY = "latinpro-push-owner";
/** The address already confirmed in this visit. */
const CONFIRMED_KEY = "latinpro-push-confirmed";

/* -- What this device is ------------------------------------------------------------------ */

export function isAppleMobile(): boolean {
  // An iPad says it is a Mac, but no Mac has a touch screen.
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

export const isAndroid = () => /Android/.test(navigator.userAgent);

/** Opened from its icon and not in a browser tab. */
export function isInstalled(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

const canPush = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/* -- Storage: a browser may refuse it, and then she turns them on again ------------------------ */

function read(storage: () => Storage, key: string): string | null {
  try {
    return storage().getItem(key);
  } catch {
    return null;
  }
}

function write(storage: () => Storage, key: string, value: string | null) {
  try {
    if (value === null) storage().removeItem(key);
    else storage().setItem(key, value);
  } catch {
    // Private windows and full disks.
  }
}

const local = () => window.localStorage;
const session = () => window.sessionStorage;

/* -- Subscription ------------------------------------------------------------------------- */

function bytesOf(base64Url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64Url.replaceAll("-", "+").replaceAll("_", "/");
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
}

function hasKey(subscription: PushSubscription, publicKey: string): boolean {
  const current = subscription.options?.applicationServerKey;
  if (!current) return true;
  const expected = bytesOf(publicKey);
  const actual = new Uint8Array(current);
  return actual.length === expected.length && actual.every((byte, index) => byte === expected[index]);
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration("/");
  return (await registration?.pushManager.getSubscription()) ?? null;
}

async function subscribe(publicKey: string): Promise<PushSubscription> {
  await navigator.serviceWorker.register(WORKER, { scope: "/", updateViaCache: "none" });
  const { pushManager } = await navigator.serviceWorker.ready;
  const existing = await pushManager.getSubscription();
  if (existing && hasKey(existing, publicKey)) return existing;
  // Made with an earlier key: the push service would refuse what is sent to it.
  await existing?.unsubscribe();
  return pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytesOf(publicKey) });
}

/* -- Store --------------------------------------------------------------------------------- */

export function createPushDevice(publicKey: string | undefined) {
  let state: DeviceState = "checking";
  const listeners = new Set<() => void>();

  function set(next: DeviceState) {
    if (next === state) return;
    state = next;
    listeners.forEach((listener) => listener());
  }

  async function find(userId: string): Promise<DeviceState> {
    if (!publicKey) return "unavailable";
    if (!canPush()) return isAppleMobile() && !isInstalled() ? "install" : "unsupported";
    if (Notification.permission === "denied") return "denied";
    if (Notification.permission !== "granted" || read(local, OWNER_KEY) !== userId) return "off";
    return (await currentSubscription()) ? "on" : "off";
  }

  async function check(userId: string) {
    set(await find(userId).catch(() => "unsupported" as const));
  }

  /** Asks for the permission, which a browser allows only from a press, and saves the device. */
  async function turnOn(userId: string, save: SaveDevice): Promise<TurnOnResult> {
    if (!publicKey || !canPush()) return "error";
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        await check(userId);
        return permission === "denied" ? "denied" : "dismissed";
      }
      const subscription = await subscribe(publicKey);
      if ((await save(subscription.toJSON())).status !== "saved") return "error";
      write(local, OWNER_KEY, userId);
      write(session, CONFIRMED_KEY, subscription.endpoint);
      set("on");
      return "on";
    } catch (error) {
      console.error(`push: ${error instanceof Error ? error.name : "not turned on"}`);
      return "error";
    }
  }

  async function turnOff(remove: RemoveDevice): Promise<boolean> {
    try {
      const subscription = await currentSubscription();
      write(local, OWNER_KEY, null);
      write(session, CONFIRMED_KEY, null);
      await subscription?.unsubscribe();
      set("off");
      // Without it the first notice finds the device gone and the server forgets it then.
      if (subscription) await remove(subscription.endpoint);
      return true;
    } catch (error) {
      console.error(`push: ${error instanceof Error ? error.name : "not turned off"}`);
      return false;
    }
  }

  /**
   * On each visit of who turned them on: gets back the device the browser may have changed,
   * and confirms it once per visit. Never asks for anything.
   */
  async function resume(userId: string, save: SaveDevice): Promise<void> {
    try {
      if (publicKey && canPush() && Notification.permission === "granted" && read(local, OWNER_KEY) === userId) {
        const subscription = await subscribe(publicKey);
        if (read(session, CONFIRMED_KEY) !== subscription.endpoint) {
          const { status } = await save(subscription.toJSON());
          if (status === "saved") write(session, CONFIRMED_KEY, subscription.endpoint);
        }
      }
    } catch (error) {
      console.error(`push: ${error instanceof Error ? error.name : "not resumed"}`);
    }
    await check(userId);
  }

  return {
    /** Looks again, without asking for anything: she may have changed it in the phone. */
    check,
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    turnOn,
    turnOff,
    resume,
  };
}

export type PushDevice = ReturnType<typeof createPushDevice>;

/** The one of this browser. The key is inlined by Next.js, so it is named literally. */
export const pushDevice = createPushDevice(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || undefined);

/** On the login screen nobody is signed in: this phone takes no more notices until she comes back. */
export async function silenceDevice(): Promise<void> {
  try {
    if (!canPush()) return;
    write(session, CONFIRMED_KEY, null);
    await (await currentSubscription())?.unsubscribe();
  } catch (error) {
    console.error(`push: ${error instanceof Error ? error.name : "not silenced"}`);
  }
}
