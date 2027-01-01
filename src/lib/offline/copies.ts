/*
 * The browser side of public/sw.js: registers it and tells it what to keep and when to delete
 * it. Without service workers the screens work the same, only not without signal.
 */

const WORKER = "/sw.js";

type Message =
  | { type: "keep"; paths: readonly string[]; owner?: string }
  | { type: "forget" | "forget-copies" };

const supported = () => typeof navigator !== "undefined" && "serviceWorker" in navigator;

/**
 * Keeps these pages as the server renders them now, to open them later without signal.
 * `owner`: who is signed in; the copies of anybody else are deleted first.
 */
export async function keepPages(paths: readonly string[], owner?: string): Promise<void> {
  if (!supported()) return;
  try {
    await navigator.serviceWorker.register(WORKER, { scope: "/", updateViaCache: "none" });
    const registration = await navigator.serviceWorker.ready;
    registration.active?.postMessage({ type: "keep", paths, owner } satisfies Message);
  } catch (error) {
    console.error(`service worker: ${error instanceof Error ? error.message : "not registered"}`);
  }
}

async function tell(message: Message): Promise<void> {
  if (!supported()) return;
  const registration = await navigator.serviceWorker.getRegistration("/").catch(() => undefined);
  registration?.active?.postMessage(message);
}

/** Deletes the copies and closes the notices: nobody is signed in on this device any more. */
export const forgetPages = () => tell({ type: "forget" });

/** Deletes only the copies: she is signing out, or her session ended. */
export const forgetCopies = () => tell({ type: "forget-copies" });
