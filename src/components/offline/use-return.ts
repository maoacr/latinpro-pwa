"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import { wantedAddress } from "@/lib/offline/paths";
import { hasSignal, waitForSignal } from "@/lib/offline/signal";

/** Long enough to read where she is before the app takes her back. */
const FIRST_TRY_MS = 2000;

const never = () => () => {};

/**
 * For the pages that open without signal: goes by itself to the screen she wanted, or `home`,
 * as soon as the app answers. The address is read in the browser, because the page that was
 * kept is the same for all of them.
 */
export function useReturn(home: string) {
  const search = useSyncExternalStore(never, () => window.location.search, () => "");
  const wanted = wantedAddress(search, home);
  const [state, setState] = useState<"idle" | "trying" | "silent">("idle");

  // A whole load, not a change of screen: the kept page may be of an earlier version of the app.
  useEffect(
    () => waitForSignal({ firstTryMs: FIRST_TRY_MS, onReturn: () => window.location.replace(wanted) }),
    [wanted],
  );

  async function retry() {
    setState("trying");
    if (await hasSignal()) window.location.replace(wanted);
    else setState("silent");
  }

  return { wanted, state, retry };
}
