"use client";

import { useRouter } from "next/navigation";
import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { type FinalValue, type Mark, type RejectReason, markKey } from "@/lib/attendance/marks";
import { type KeptPath, keepPage } from "@/lib/attendance/offline-page";
import { type MarkQueue, createIndexedDbQueue, withMemoryFallback } from "@/lib/attendance/queue";
import { type SendMarks, type SyncFailure, type SyncReport, sendMarks, syncMarks } from "@/lib/attendance/sync";

/*
 * Attendance marks of this device (ADR-0027), for the whole area of the coach and the
 * admin: marks made without signal are sent from whatever screen is open when it comes
 * back. The "Asistencia" screens save through `useAttendanceSync` and read what is still
 * waiting, what the server answered and what needs a decision.
 */

export type SaveOutcome =
  /** On the server. */
  | "saved"
  /** On the device, waiting for signal. */
  | "queued"
  /** On the device: the session ended or the server failed (`failure` says which). */
  | "failed"
  /** Someone else marked it later, or the server did not take it: see `notices`. */
  | "notice";

export type Notice =
  | { kind: "conflict"; mark: Mark; final: FinalValue }
  | { kind: "rejected"; mark: Mark; reason: RejectReason };

type AttendanceSync = {
  online: boolean;
  syncing: boolean;
  failure: SyncFailure | null;
  /** Marks waiting on the device, by markKey. */
  pending: ReadonlyMap<string, Mark>;
  /** Values the server answered since the page was loaded, by markKey. */
  finals: ReadonlyMap<string, FinalValue>;
  notices: readonly Notice[];
  save: (marks: readonly Mark[]) => Promise<SaveOutcome>;
  retry: () => Promise<void>;
  dismiss: (notice: Notice) => void;
};

const Context = createContext<AttendanceSync | null>(null);

export function useAttendanceSync(): AttendanceSync {
  const value = useContext(Context);
  if (!value) throw new Error("useAttendanceSync needs an AttendanceSyncProvider");
  return value;
}

/** How often to try again while there are marks waiting. */
const RETRY_MS = 30_000;

function subscribeToConnection(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

function outcomeOf(report: SyncReport, marks: readonly Mark[]): SaveOutcome {
  if (report.failure) return report.failure === "network" ? "queued" : "failed";
  const ids = new Set(marks.map(({ id }) => id));
  return noticesOf(report).some(({ mark }) => ids.has(mark.id)) ? "notice" : "saved";
}

/** A later mark with the same value is not a conflict: both said the same. */
function noticesOf(report: SyncReport): Notice[] {
  return [
    ...report.superseded
      .filter(({ mark, final }) => mark.status !== final.status)
      .map(({ mark, final }): Notice => ({ kind: "conflict", mark, final })),
    ...report.rejected.map(({ mark, reason }): Notice => ({ kind: "rejected", mark, reason })),
  ];
}

const isSettled = (report: SyncReport) =>
  report.applied.length + report.superseded.length + report.rejected.length > 0;

export function AttendanceSyncProvider({
  keptPath,
  queue: givenQueue,
  send = sendMarks,
  children,
}: {
  /** The page of this area that opens without signal. */
  keptPath: KeptPath;
  queue?: MarkQueue;
  send?: SendMarks;
  children: ReactNode;
}) {
  const router = useRouter();
  const [queue] = useState(() => givenQueue ?? withMemoryFallback(createIndexedDbQueue()));
  const online = useSyncExternalStore(
    subscribeToConnection,
    () => navigator.onLine,
    () => true,
  );
  const [syncing, setSyncing] = useState(false);
  const [failure, setFailure] = useState<SyncFailure | null>(null);
  const [pending, setPending] = useState<ReadonlyMap<string, Mark>>(new Map());
  const [finals, setFinals] = useState<ReadonlyMap<string, FinalValue>>(new Map());
  const [notices, setNotices] = useState<readonly Notice[]>([]);

  const readQueue = useCallback(async () => {
    const marks = await queue.all();
    setPending(new Map(marks.map((mark) => [markKey(mark), mark])));
    return marks;
  }, [queue]);

  // One sync at a time: the next one waits, so it also sends what was added meanwhile.
  const last = useRef<Promise<unknown>>(Promise.resolve());
  const sync = useCallback((): Promise<SyncReport> => {
    async function run() {
      setSyncing(true);
      try {
        const report = await syncMarks({ queue, send });
        const answered = [...report.applied, ...report.superseded];
        if (answered.length) {
          setFinals((current) => {
            const next = new Map(current);
            for (const { mark, final } of answered) next.set(markKey(mark), final);
            return next;
          });
        }
        const found = noticesOf(report);
        if (found.length) setNotices((current) => [...current, ...found]);
        setFailure(report.failure);
        await readQueue();
        if (isSettled(report)) {
          router.refresh();
          void keepPage(keptPath);
        }
        return report;
      } finally {
        setSyncing(false);
      }
    }
    const next = last.current.then(run, run);
    last.current = next.catch(() => undefined);
    return next;
  }, [keptPath, queue, readQueue, router, send]);

  const syncIfWaiting = useCallback(async () => {
    if ((await readQueue()).length > 0) await sync();
  }, [readQueue, sync]);

  // When the area opens and every time the signal comes back; without it, only reads.
  useEffect(() => {
    if (online) void keepPage(keptPath);
    const timer = setTimeout(() => void (online ? syncIfWaiting() : readQueue()));
    return () => clearTimeout(timer);
  }, [keptPath, online, readQueue, syncIfWaiting]);

  // The browser can say there is a connection when nothing answers: keep trying.
  const isWaiting = pending.size > 0;
  useEffect(() => {
    if (!isWaiting || !online) return;
    const again = () => {
      if (document.visibilityState === "visible") void syncIfWaiting();
    };
    const timer = setInterval(again, RETRY_MS);
    document.addEventListener("visibilitychange", again);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", again);
    };
  }, [isWaiting, online, syncIfWaiting]);

  const save = useCallback(
    async (marks: readonly Mark[]) => {
      await queue.put(marks);
      await readQueue();
      return outcomeOf(await sync(), marks);
    },
    [queue, readQueue, sync],
  );

  const retry = useCallback(async () => {
    await sync();
  }, [sync]);

  const dismiss = useCallback(
    (notice: Notice) => setNotices((current) => current.filter((entry) => entry !== notice)),
    [],
  );

  const value = useMemo(
    () => ({ online, syncing, failure, pending, finals, notices, save, retry, dismiss }),
    [online, syncing, failure, pending, finals, notices, save, retry, dismiss],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
