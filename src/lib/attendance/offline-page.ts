import type { ADMIN_ATTENDANCE_PATH, COACH_ATTENDANCE_PATH } from "./classes";

/*
 * The browser side of public/sw.js: registers it and tells it which page to keep. Without
 * service workers the screens work the same, only not without signal.
 */

const WORKER = "/sw.js";

export type KeptPath = typeof COACH_ATTENDANCE_PATH | typeof ADMIN_ATTENDANCE_PATH;

const supported = () => typeof navigator !== "undefined" && "serviceWorker" in navigator;

/** Keeps the page as the server renders it now, to open it later without signal. */
export async function keepPage(path: KeptPath): Promise<void> {
  if (!supported()) return;
  try {
    await navigator.serviceWorker.register(WORKER, { scope: "/", updateViaCache: "none" });
    const registration = await navigator.serviceWorker.ready;
    registration.active?.postMessage({ type: "keep", path });
  } catch (error) {
    console.error(`service worker: ${error instanceof Error ? error.message : "not registered"}`);
  }
}

/** Deletes the kept pages: nobody is signed in on this device any more. */
export async function forgetPages(): Promise<void> {
  if (!supported()) return;
  const registration = await navigator.serviceWorker.getRegistration("/").catch(() => undefined);
  registration?.active?.postMessage({ type: "forget" });
}
