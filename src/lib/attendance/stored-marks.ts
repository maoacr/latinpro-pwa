import { type Mark, markSchema } from "./marks";

/*
 * How a mark is written on the device (ADR-0027). A mark can wait for days and the app changes
 * meanwhile, so each one says the version of its shape and the next app still reads it.
 *
 * To change the shape of a mark:
 * 1. Raise MARK_VERSION and add to UPGRADES how the one before becomes the new one.
 * 2. Add an example of the new one to KEPT_EXAMPLES in stored-marks.test.ts, without touching the
 *    earlier examples: they are what phones out there have.
 * 3. Keep POST /api/asistencia reading the earlier shapes: a page kept without signal sends with the
 *    code it was kept with.
 *
 * Do not raise the version of the IndexedDB database for this: a page kept with the earlier code
 * could no longer open it, and what it marked would be gone when it closes.
 */

export const MARK_VERSION = 1;

/** From the version in the key to the next one. */
const UPGRADES: Record<number, (mark: Record<string, unknown>) => Record<string, unknown>> = {};

export type StoredMark = Mark & { v: number };

export const toStored = (mark: Mark): StoredMark => ({ ...mark, v: MARK_VERSION });

/**
 * The mark as this app uses it; null when it cannot be read, which happens with one written by a
 * later version. That one is not sent and not deleted: it waits for the app that knows it.
 */
export function fromStored(stored: unknown): Mark | null {
  if (typeof stored !== "object" || stored === null) return null;
  // The first ones were written without a version.
  const { v = 1, ...rest } = stored as Record<string, unknown>;
  if (typeof v !== "number" || v > MARK_VERSION) return null;
  let mark: Record<string, unknown> = rest;
  for (let version = v; version < MARK_VERSION; version++) mark = UPGRADES[version](mark);
  const parsed = markSchema.safeParse(mark);
  return parsed.success ? parsed.data : null;
}
