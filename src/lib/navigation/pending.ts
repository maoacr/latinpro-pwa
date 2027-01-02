/*
 * Whether somebody asked for a screen that has not arrived yet (log L106). The links and the
 * filters say when they start and when they end; the shell shows it.
 */

let asked = 0;
const listeners = new Set<() => void>();

function change(by: number) {
  asked += by;
  for (const listener of listeners) listener();
}

/** Counts one more; the answer takes it away, only once. */
export function startNavigation(): () => void {
  let isOpen = true;
  change(1);
  return () => {
    if (!isOpen) return;
    isOpen = false;
    change(-1);
  };
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const isNavigating = () => asked > 0;
