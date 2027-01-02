import type { LineEvents } from "./line";

/*
 * Keeps an open app up to date (ADR-0039, log L108), outside React so it can be tested.
 *
 * - While the app is in sight it listens to her channel: a signal brings the screen again.
 * - Out of sight for a moment it lets go of the connection, which costs battery and counts against
 *   the plan. Back in sight, it brings the screen again, whatever changed meanwhile.
 * - A channel that connects, or cannot, may have missed something: it compares what the bell says
 *   with the database, each minute while there is no channel.
 */

/** Going to another app and right back is not leaving. */
export const AWAY_MS = 10_000;
/** Without a channel, how often it looks. */
export const LOOK_EVERY_MS = 60_000;
/** Several notices of one change are one refresh. */
export const TOGETHER_MS = 300;
/** Refused this many times in a row, it stops trying until the next look. */
export const MAX_FAILURES = 5;

export type LiveOptions = {
  openLine(on: LineEvents): () => void;
  /** What the bell should say, or null without an answer. */
  readMark(): Promise<string | null>;
  /** What the bell of this screen says. */
  shownMark(): string;
  refresh(): void;
};

export type Live = {
  /** Something says that there may be news: looks now. */
  look(): void;
  stop(): void;
};

const isInSight = () => document.visibilityState === "visible";

export function keepLive({ openLine, readMark, shownMark, refresh }: LiveOptions): Live {
  let closeLine: (() => void) | null = null;
  let isConnected = false;
  let failures = 0;
  let leftAt: number | null = null;
  let leaving: ReturnType<typeof setTimeout> | undefined;
  let refreshing: ReturnType<typeof setTimeout> | undefined;

  function refreshSoon() {
    clearTimeout(refreshing);
    refreshing = setTimeout(refresh, TOGETHER_MS);
  }

  /** It also proves that there is signal: a refresh without it would leave the screen. */
  async function look({ always }: { always: boolean }) {
    const mark = await readMark().catch(() => null);
    if (mark !== null && isInSight() && (always || mark !== shownMark())) refreshSoon();
  }

  function close() {
    closeLine?.();
    closeLine = null;
    isConnected = false;
  }

  function open() {
    if (closeLine) return;
    failures = 0;
    closeLine = openLine({
      signal: refreshSoon,
      ready() {
        isConnected = true;
        failures = 0;
        void look({ always: false });
      },
      lost() {
        isConnected = false;
        failures += 1;
        if (failures >= MAX_FAILURES) close();
      },
    });
  }

  function onVisibility() {
    clearTimeout(leaving);
    if (!isInSight()) {
      leftAt ??= Date.now();
      leaving = setTimeout(close, AWAY_MS);
      return;
    }
    // The phone stops the timers of what is out of sight: the clock decides.
    if (leftAt !== null && Date.now() - leftAt >= AWAY_MS) {
      close();
      void look({ always: true });
    }
    leftAt = null;
    open();
  }

  const looking = setInterval(() => {
    if (!isInSight() || isConnected) return;
    void look({ always: false });
    open();
  }, LOOK_EVERY_MS);

  document.addEventListener("visibilitychange", onVisibility);
  if (isInSight()) open();
  else leftAt = Date.now();

  return {
    look: () => void look({ always: false }),
    stop() {
      document.removeEventListener("visibilitychange", onVisibility);
      clearInterval(looking);
      clearTimeout(leaving);
      clearTimeout(refreshing);
      close();
    },
  };
}
