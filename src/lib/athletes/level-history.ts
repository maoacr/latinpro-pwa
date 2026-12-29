/*
 * Level history of an enrollment (S10; ADR-0036, log L54). The admin records each
 * level/modality change with an "Aplica desde" date, past (backdating) or future
 * (scheduled). The current entry is the latest one effective on or before today in
 * America/Bogota (ADR-0011): the same rule as public.current_enrollment_level().
 * S11: a daily job applies scheduled entries on their date, the effective date is never
 * earlier than the registration date, and a scheduled entry can be cancelled.
 */

const ZONE = "America/Bogota";

type Dated = { id: string; effectiveFrom: string; createdAt: string };

/** Today in Bogotá as YYYY-MM-DD. */
export function bogotaToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/**
 * Registration date of an athlete (S11): the Bogotá day her profile was created.
 * "Aplica desde" is never earlier (same rule as the database trigger).
 */
export function registrationDate(createdAt: string): string {
  return bogotaToday(new Date(createdAt));
}

/** Newest first: effective date, then creation time, then id (database order). */
function compareNewestFirst(a: Dated, b: Dated): number {
  return (
    b.effectiveFrom.localeCompare(a.effectiveFrom) ||
    b.createdAt.localeCompare(a.createdAt) ||
    b.id.localeCompare(a.id)
  );
}

export function newestFirst<T extends Dated>(entries: readonly T[]): T[] {
  return [...entries].sort(compareNewestFirst);
}

/** Latest entry effective on or before `today`; null when every entry is scheduled. */
export function currentEntry<T extends Dated>(entries: readonly T[], today: string): T | null {
  return newestFirst(entries).find((entry) => entry.effectiveFrom <= today) ?? null;
}

/** A future entry: a scheduled change ("Programado"). */
export function isScheduled(entry: Pick<Dated, "effectiveFrom">, today: string): boolean {
  return entry.effectiveFrom > today;
}

/** "15 de enero de 2020" for the date-only value YYYY-MM-DD. */
export function formatEffectiveDate(isoDate: string): string {
  return new Intl.DateTimeFormat("es-CO", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${isoDate}T00:00:00Z`));
}

/** A real calendar date written as YYYY-MM-DD (what `<input type="date">` sends). */
export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
