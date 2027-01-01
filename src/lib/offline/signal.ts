/*
 * Whether the app can be reached (ADR-0027). `navigator.onLine` only says that the phone has a
 * network: in a gym with one bar, or on a Wi-Fi without internet, nothing answers.
 */

/** A small file of this site that needs no session. The service worker leaves it alone. */
const PROBE = "/manifest.webmanifest";
const PROBE_TIMEOUT_MS = 5000;
const RETRY_MS = 10_000;

export async function hasSignal(): Promise<boolean> {
  if (!navigator.onLine) return false;
  try {
    const response = await fetch(PROBE, {
      method: "HEAD",
      cache: "no-store",
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Calls `onReturn` once, as soon as the app answers: it looks after `firstTryMs`, when the
 * phone finds a network, when the screen is seen again, and every few seconds while it is seen.
 * `onSilence` runs each time nothing answers. Returns how to stop.
 */
export function waitForSignal({
  onReturn,
  onSilence,
  firstTryMs = 0,
}: {
  onReturn: () => void;
  onSilence?: () => void;
  firstTryMs?: number;
}): () => void {
  let isOver = false;
  let isLooking = false;

  async function look() {
    if (isOver || isLooking || document.visibilityState === "hidden") return;
    isLooking = true;
    const answers = await hasSignal();
    isLooking = false;
    if (isOver) return;
    if (!answers) {
      onSilence?.();
      return;
    }
    stop();
    onReturn();
  }

  const first = setTimeout(look, firstTryMs);
  const timer = setInterval(look, RETRY_MS);
  window.addEventListener("online", look);
  document.addEventListener("visibilitychange", look);

  function stop() {
    isOver = true;
    clearTimeout(first);
    clearInterval(timer);
    window.removeEventListener("online", look);
    document.removeEventListener("visibilitychange", look);
  }
  return stop;
}
