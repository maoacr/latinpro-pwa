import { z } from "zod";

import { ATTENDANCE_STATUSES, type AttendanceClass, type AttendanceStatus, type ClassRef, classKey } from "./classes";

/*
 * A mark is what someone tapped: this athlete, in this class, came or not. It is made on
 * the device with its own id and time, kept there until the server answers, and can be
 * sent more than once (ADR-0027).
 */

export type Mark = ClassRef & {
  /** Given by the device: the server recognizes a mark sent twice. */
  id: string;
  /** Who made it: another account on the same device never sends it as its own. */
  userId: string;
  athleteId: string;
  status: AttendanceStatus;
  /** Clock of the device. */
  markedAt: string;
};

/** The class and athlete a mark is about: a newer mark replaces the one before. */
export function markKey(mark: ClassRef & { athleteId: string }): string {
  return `${classKey(mark)}_${mark.athleteId}`;
}

export function newMark(
  ref: ClassRef,
  mark: Pick<Mark, "userId" | "athleteId" | "status">,
  { id = crypto.randomUUID(), now = new Date() }: { id?: string; now?: Date } = {},
): Mark {
  return {
    id,
    userId: mark.userId,
    groupId: ref.groupId,
    date: ref.date,
    startsAt: ref.startsAt,
    athleteId: mark.athleteId,
    status: mark.status,
    markedAt: now.toISOString(),
  };
}

/* -- Wire format of POST /api/asistencia --------------------------------------------- */

export const ATTENDANCE_API = "/api/asistencia";

/** Marks per request; the rest goes in the next one. */
export const MAX_MARKS = 400;

/** Also what is kept on the device: see stored-marks.ts before changing it. */
export const markSchema = z.object({
  id: z.uuid(),
  userId: z.uuid(),
  groupId: z.uuid(),
  date: z.iso.date(),
  startsAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  athleteId: z.uuid(),
  status: z.enum(ATTENDANCE_STATUSES),
  markedAt: z.iso.datetime(),
});

export const syncRequestSchema = z.object({
  /** Clock of the device when sending: only the time elapsed since each mark is trusted. */
  sentAt: z.iso.datetime(),
  marks: z.array(markSchema).min(1).max(MAX_MARKS),
});

export type SyncRequest = z.output<typeof syncRequestSchema>;

/** The same request, mark by mark: one that cannot be read does not hold back the others. */
export const looseSyncRequestSchema = syncRequestSchema.extend({
  marks: z.array(z.unknown()).min(1).max(MAX_MARKS),
});

/** Why the server did not take a mark. */
export const REJECT_REASONS = ["not_in_group", "out_of_window", "no_class", "forbidden"] as const;
export type RejectReason = (typeof REJECT_REASONS)[number];

/** The attendance that stands after a mark. */
const finalSchema = z.object({
  status: z.enum(ATTENDANCE_STATUSES),
  markedAt: z.string(),
  markedBy: z.string().nullable(),
});
export type FinalValue = z.output<typeof finalSchema>;

export const markResultSchema = z.discriminatedUnion("outcome", [
  z.object({ id: z.uuid(), outcome: z.literal("applied"), final: finalSchema }),
  z.object({ id: z.uuid(), outcome: z.literal("superseded"), final: finalSchema }),
  z.object({ id: z.uuid(), outcome: z.literal("rejected"), reason: z.enum(REJECT_REASONS) }),
  /** Of another account of this device: it waits for that account. */
  z.object({ id: z.uuid(), outcome: z.literal("other_user") }),
  /** The server failed: it stays on the device. */
  z.object({ id: z.uuid(), outcome: z.literal("retry") }),
]);
export type MarkResult = z.output<typeof markResultSchema>;

export const syncResponseSchema = z.object({ results: z.array(markResultSchema) });

/* -- Marks over the classes the server sent ------------------------------------------ */

export type Overlay = {
  /** Final values the server answered after the classes were loaded, by markKey. */
  finals: ReadonlyMap<string, FinalValue>;
  /** Marks still on the device, by markKey. */
  pending: ReadonlyMap<string, Mark>;
};

type Marked = { status: AttendanceStatus | null; markedAt: string | null; markedBy: string | null };

/** The value of an athlete in a class: what waits on the device, or the latest the server said. */
export function currentValue<M extends Marked>(key: string, loaded: M, { finals, pending }: Overlay): M {
  const waiting = pending.get(key);
  if (waiting) return { ...loaded, status: waiting.status, markedAt: waiting.markedAt, markedBy: null };
  const final = finals.get(key);
  const isNewer = final && (!loaded.markedAt || Date.parse(final.markedAt) >= Date.parse(loaded.markedAt));
  return isNewer ? { ...loaded, ...final } : loaded;
}

/** The classes as this device knows them: what it marked and synced shows before a reload. */
export function applyOverlay(classes: readonly AttendanceClass[], overlay: Overlay): AttendanceClass[] {
  return classes.map((item) => ({
    ...item,
    athletes: item.athletes.map((athlete) =>
      currentValue(markKey({ ...item, athleteId: athlete.id }), athlete, overlay),
    ),
  }));
}
