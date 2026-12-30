import {
  ATTENDANCE_API,
  type FinalValue,
  MAX_MARKS,
  type Mark,
  type MarkResult,
  type RejectReason,
  type SyncRequest,
  syncResponseSchema,
} from "./marks";
import type { MarkQueue } from "./queue";

/*
 * Sends the marks of the device and settles each one with the answer (ADR-0027): applied
 * and superseded marks leave the queue, rejected ones too, with the reason, and everything
 * else waits for the next time.
 */

/** Why the queue could not be sent: no signal, no session, or the server failed. */
export type SyncFailure = "network" | "session" | "server";

export class SyncError extends Error {
  constructor(readonly failure: SyncFailure) {
    super(`attendance sync: ${failure}`);
  }
}

export type SendMarks = (request: SyncRequest) => Promise<MarkResult[]>;

export type SyncReport = {
  failure: SyncFailure | null;
  applied: Array<{ mark: Mark; final: FinalValue }>;
  /** Someone marked it later: `final` stands. */
  superseded: Array<{ mark: Mark; final: FinalValue }>;
  rejected: Array<{ mark: Mark; reason: RejectReason }>;
};

export async function syncMarks({
  queue,
  send,
  now = () => new Date(),
}: {
  queue: MarkQueue;
  send: SendMarks;
  now?: () => Date;
}): Promise<SyncReport> {
  const report: SyncReport = { failure: null, applied: [], superseded: [], rejected: [] };
  const waiting = await queue.all();

  for (let start = 0; start < waiting.length; start += MAX_MARKS) {
    const marks = waiting.slice(start, start + MAX_MARKS);
    let results: MarkResult[];
    try {
      results = await send({ sentAt: now().toISOString(), marks });
    } catch (error) {
      report.failure = error instanceof SyncError ? error.failure : "network";
      return report;
    }

    const byId = new Map(results.map((result) => [result.id, result]));
    const settled: Mark[] = [];
    for (const mark of marks) {
      const result = byId.get(mark.id);
      if (!result || result.outcome === "retry") {
        report.failure = "server";
      } else if (result.outcome === "rejected") {
        report.rejected.push({ mark, reason: result.reason });
        settled.push(mark);
      } else if (result.outcome !== "other_user") {
        report[result.outcome].push({ mark, final: result.final });
        settled.push(mark);
      }
    }
    if (settled.length) await queue.remove(settled);
  }
  return report;
}

/** Without an answer in this time the signal is as good as none. */
const TIMEOUT_MS = 15_000;

export const sendMarks: SendMarks = async (request) => {
  let response: Response;
  try {
    response = await fetch(ATTENDANCE_API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new SyncError("network");
  }
  if (response.status === 401) throw new SyncError("session");
  if (!response.ok) throw new SyncError("server");
  const parsed = syncResponseSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new SyncError("server");
  return parsed.data.results;
};
