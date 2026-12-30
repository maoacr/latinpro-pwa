import { type FinalValue, type Mark, type RejectReason, markKey } from "./marks";
import type { MarkQueue } from "./queue";
import { type SendMarks, type SyncFailure, type SyncReport, syncMarks } from "./sync";

/*
 * State of the attendance marks of this device (ADR-0027): what is waiting, what the
 * server answered and what needs a decision. It lives outside React, so only the screens
 * that read it are drawn again when it changes.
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

export type DeviceState = {
  syncing: boolean;
  failure: SyncFailure | null;
  /** Marks waiting on the device, by markKey. */
  pending: ReadonlyMap<string, Mark>;
  /** Values the server answered since the page was loaded, by markKey. */
  finals: ReadonlyMap<string, FinalValue>;
  notices: readonly Notice[];
};

export const INITIAL_STATE: DeviceState = {
  syncing: false,
  failure: null,
  pending: new Map(),
  finals: new Map(),
  notices: [],
};

export type DeviceEvents = {
  /** The area opened with signal, or the signal came back. */
  onConnected: () => void;
  /** The server took marks: what is on the screen is no longer the last value. */
  onSettled: () => void;
};

export type DeviceSync = {
  getState: () => DeviceState;
  subscribe: (listener: () => void) => () => void;
  /** Sends what is waiting now, when the signal comes back and from time to time. Returns how to stop. */
  start: (events: DeviceEvents) => () => void;
  save: (marks: readonly Mark[]) => Promise<SaveOutcome>;
  retry: () => Promise<void>;
  dismiss: (notice: Notice) => void;
};

/** How often to try again while there are marks waiting. */
const RETRY_MS = 30_000;

/** A later mark with the same value is not a conflict: both said the same. */
function noticesOf(report: SyncReport): Notice[] {
  return [
    ...report.superseded
      .filter(({ mark, final }) => mark.status !== final.status)
      .map(({ mark, final }): Notice => ({ kind: "conflict", mark, final })),
    ...report.rejected.map(({ mark, reason }): Notice => ({ kind: "rejected", mark, reason })),
  ];
}

function outcomeOf(report: SyncReport, marks: readonly Mark[]): SaveOutcome {
  if (report.failure) return report.failure === "network" ? "queued" : "failed";
  const ids = new Set(marks.map(({ id }) => id));
  return noticesOf(report).some(({ mark }) => ids.has(mark.id)) ? "notice" : "saved";
}

const isSettled = (report: SyncReport) =>
  report.applied.length + report.superseded.length + report.rejected.length > 0;

function withAnswers(finals: DeviceState["finals"], report: SyncReport): DeviceState["finals"] {
  const answered = [...report.applied, ...report.superseded];
  if (answered.length === 0) return finals;
  return new Map([...finals, ...answered.map(({ mark, final }) => [markKey(mark), final] as const)]);
}

export function createDeviceSync({ queue, send }: { queue: MarkQueue; send: SendMarks }): DeviceSync {
  let state = INITIAL_STATE;
  let events: DeviceEvents | null = null;
  const listeners = new Set<() => void>();

  function update(change: Partial<DeviceState>) {
    state = { ...state, ...change };
    listeners.forEach((listener) => listener());
  }

  async function readQueue(): Promise<number> {
    const marks = await queue.all();
    if (marks.length > 0 || state.pending.size > 0) {
      update({ pending: new Map(marks.map((mark) => [markKey(mark), mark])) });
    }
    return marks.length;
  }

  async function run(): Promise<SyncReport> {
    update({ syncing: true });
    try {
      const report = await syncMarks({ queue, send });
      update({
        failure: report.failure,
        finals: withAnswers(state.finals, report),
        notices: [...state.notices, ...noticesOf(report)],
      });
      await readQueue();
      if (isSettled(report)) events?.onSettled();
      return report;
    } finally {
      update({ syncing: false });
    }
  }

  // One sync at a time: the next one waits, so it also sends what was added meanwhile.
  let last: Promise<unknown> = Promise.resolve();
  function sync(): Promise<SyncReport> {
    const next = last.then(run, run);
    last = next.catch(() => undefined);
    return next;
  }

  async function syncIfWaiting() {
    if ((await readQueue()) > 0 && navigator.onLine) await sync();
  }

  function start(given: DeviceEvents) {
    events = given;
    const connect = () => {
      if (navigator.onLine) given.onConnected();
      void syncIfWaiting();
    };
    // The browser can say there is a connection when nothing answers: keep trying.
    const again = () => {
      if (state.pending.size > 0 && document.visibilityState === "visible") void syncIfWaiting();
    };
    connect();
    const timer = setInterval(again, RETRY_MS);
    window.addEventListener("online", connect);
    document.addEventListener("visibilitychange", again);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", connect);
      document.removeEventListener("visibilitychange", again);
    };
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    start,
    async save(marks) {
      await queue.put(marks);
      await readQueue();
      return outcomeOf(await sync(), marks);
    },
    async retry() {
      await sync();
    },
    dismiss(notice) {
      update({ notices: state.notices.filter((entry) => entry !== notice) });
    },
  };
}
