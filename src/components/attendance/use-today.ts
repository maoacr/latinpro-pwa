import { useSyncExternalStore } from "react";

import { bogotaDate } from "@/lib/attendance/dates";

const CHECK_MS = 60_000;

function subscribe(onChange: () => void) {
  const timer = setInterval(onChange, CHECK_MS);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", onChange);
  };
}

/**
 * Today in Bogotá by the clock of the device: the page can be one kept from another day,
 * opened without signal. `rendered` is the day the server rendered it.
 */
export function useToday(rendered: string): string {
  return useSyncExternalStore(
    subscribe,
    () => bogotaDate(new Date()),
    () => rendered,
  );
}
