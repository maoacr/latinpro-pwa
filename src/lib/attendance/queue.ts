import { type Mark, markKey } from "./marks";
import { fromStored, toStored } from "./stored-marks";

/*
 * Marks waiting on the device (ADR-0027). The screens and the sync depend on this
 * interface; IndexedDB keeps them after closing the app, and the in-memory queue is the
 * fallback where the browser does not allow storage. They hold ids, never names.
 */

export interface MarkQueue {
  all(): Promise<Mark[]>;
  /** Adds marks; the last one of each athlete and class replaces the one before. */
  put(marks: readonly Mark[]): Promise<void>;
  /** Removes marks already answered, unless a newer one took their place meanwhile. */
  remove(marks: readonly Mark[]): Promise<void>;
}

export function createMemoryQueue(): MarkQueue {
  const marks = new Map<string, Mark>();
  return {
    all: async () => [...marks.values()],
    put: async (added) => {
      for (const mark of added) marks.set(markKey(mark), mark);
    },
    remove: async (removed) => {
      for (const mark of removed) if (marks.get(markKey(mark))?.id === mark.id) marks.delete(markKey(mark));
    },
  };
}

export const DATABASE = "latinpro-asistencia";
const STORE = "marks";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    // Always 1: see stored-marks.ts.
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("indexedDB: blocked"));
  });
}

/** Runs `work` in one transaction and resolves when it is on disk. */
async function transaction<T>(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | undefined> {
  const database = await openDatabase();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = database.transaction(STORE, mode);
      const request = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request?.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    database.close();
  }
}

export function createIndexedDbQueue(): MarkQueue {
  return {
    all: async () => {
      const stored = (await transaction<unknown[]>("readonly", (store) => store.getAll())) ?? [];
      return stored.map(fromStored).filter((mark) => mark !== null);
    },
    put: async (marks) => {
      await transaction("readwrite", (store) => {
        for (const mark of marks) store.put(toStored(mark), markKey(mark));
      });
    },
    remove: async (marks) => {
      await transaction("readwrite", (store) => {
        for (const mark of marks) {
          const current = store.get(markKey(mark));
          current.onsuccess = () => {
            if ((current.result as Mark | undefined)?.id === mark.id) store.delete(markKey(mark));
          };
        }
      });
    },
  };
}

/** `primary`, or memory from the first time it fails (private browsing, storage disabled). */
export function withMemoryFallback(primary: MarkQueue, fallback: MarkQueue = createMemoryQueue()): MarkQueue {
  let queue = primary;
  async function attempt<T>(call: (target: MarkQueue) => Promise<T>): Promise<T> {
    if (queue === fallback) return call(fallback);
    try {
      return await call(primary);
    } catch (error) {
      console.error(`attendance queue: ${error instanceof Error ? error.message : "storage error"}`);
      queue = fallback;
      return call(fallback);
    }
  }
  return {
    all: () => attempt((target) => target.all()),
    put: (marks) => attempt((target) => target.put(marks)),
    remove: (marks) => attempt((target) => target.remove(marks)),
  };
}
