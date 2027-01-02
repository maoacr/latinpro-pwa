"use client";

import { useSyncExternalStore } from "react";

import { LOADING_LABEL } from "@/components/loading/parts";
import { isNavigating, subscribe } from "@/lib/navigation/pending";

/**
 * Right before the content of the shell: while a screen is on its way, a bar on top of the page
 * and the content dimmed (globals.css, `.lp-progress`). Nothing shows for less than a tenth of a
 * second. It is a live region without `role="status"`, which the skeletons have.
 */
export function NavigationProgress() {
  const isBusy = useSyncExternalStore(subscribe, isNavigating, () => false);
  return (
    <div className="lp-progress" data-busy={isBusy || undefined}>
      <span aria-live="polite" className="sr-only">
        {isBusy ? LOADING_LABEL : ""}
      </span>
    </div>
  );
}
