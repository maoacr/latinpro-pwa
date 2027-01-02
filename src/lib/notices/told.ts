/*
 * Up to which notice this device has already shown its message, for useSyncExternalStore. Only the
 * moment of a notice is kept, and of the last person who used the app here: with somebody else, or
 * without storage, the message of what is still unread shows once more.
 */

const KEY = "latinpro-notices-told-v1";

const listeners = new Set<() => void>();
/** What a private window or a full disk does not keep lasts as long as the page. */
let memory: string | null = null;

function read(): string | null {
  try {
    return memory ?? window.localStorage.getItem(KEY);
  } catch {
    return memory;
  }
}

export function subscribeToTold(listener: () => void): () => void {
  listeners.add(listener);
  // Another tab of the same person.
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** The moment of the last notice she was told of here; "" when none. */
export function toldUntil(userId: string): string {
  const [owner, at] = read()?.split(" ") ?? [];
  return owner === userId && at ? at : "";
}

export function tell(userId: string, at: string) {
  if (at <= toldUntil(userId)) return;
  const value = `${userId} ${at}`;
  try {
    window.localStorage.setItem(KEY, value);
  } catch {
    memory = value;
  }
  for (const listener of listeners) listener();
}
