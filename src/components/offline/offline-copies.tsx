"use client";

import { useEffect } from "react";

import type { AppRole } from "@/lib/auth/roles";
import { keepPages } from "@/lib/offline/copies";
import { isOnline } from "@/lib/offline/connection";
import { KEPT_PATHS } from "@/lib/offline/paths";

/** The copies ask for two pages with all their files: first the screen she opened (log L106). */
const AFTER_OPENING_MS = 3000;

/** At most one copy a minute: each one asks the server for the pages again. */
const MIN_INTERVAL_MS = 60_000;

/**
 * Keeps on this device what she can read without signal (ADR-0027): soon after the app opens, when
 * the signal comes back and when she leaves the app, so the copy has what she saw last.
 * Paints nothing.
 */
export function OfflineCopies({ role, userId }: { role: AppRole; userId: string }) {
  useEffect(() => {
    let last = -Infinity;
    const keep = () => {
      if (!isOnline() || performance.now() - last < MIN_INTERVAL_MS) return;
      last = performance.now();
      void keepPages(KEPT_PATHS[role], userId);
    };
    const onHidden = () => {
      if (document.visibilityState === "hidden") keep();
    };
    const opened = window.setTimeout(keep, AFTER_OPENING_MS);
    window.addEventListener("online", keep);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      window.clearTimeout(opened);
      window.removeEventListener("online", keep);
      document.removeEventListener("visibilitychange", onHidden);
    };
  }, [role, userId]);

  return null;
}
