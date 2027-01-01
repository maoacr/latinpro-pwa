/*
 * Dates of the attendance (ADR-0011): "YYYY-MM-DD" days of the academy (America/Bogota).
 * Shared by the server and the browser, which may keep a page open, or open it without
 * signal, on a later day than the one it was rendered.
 */

export const TIME_ZONE = "America/Bogota";

const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, dateStyle: "short" });
const SHORT = new Intl.DateTimeFormat("es-CO", { timeZone: "UTC", weekday: "short", day: "numeric" });
const LONG = new Intl.DateTimeFormat("es-CO", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
const DAY_AND_MONTH = new Intl.DateTimeFormat("es-CO", { timeZone: "UTC", day: "numeric", month: "long" });
const MOMENT = new Intl.DateTimeFormat("es-CO", {
  timeZone: TIME_ZONE,
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const atNoon = (date: string) => new Date(`${date}T12:00:00Z`);
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The day in Bogotá at `now`. */
export function bogotaDate(now: Date): string {
  return DAY.format(now);
}

/** "16:05", the time in Bogotá at `now`. */
export const bogotaTime = (now: Date): string => TIME.format(now);

/** "2026-12-30 16:05" in Bogotá: it sorts like the days and the hours of the classes. */
export const bogotaMoment = (now: Date): string => `${bogotaDate(now)} ${bogotaTime(now)}`;

export function addDays(date: string, days: number): string {
  const day = atNoon(date);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

/** Whether an address has a real day: "2027-02-31" is not one. */
export const isDate = (value: string) => /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value) && addDays(value, 0) === value;

/** ISO weekday: 1 = Monday … 7 = Sunday, as in the schedules. */
export function isoWeekday(date: string): number {
  return atNoon(date).getUTCDay() || 7;
}

export function mondayOf(date: string): string {
  return addDays(date, 1 - isoWeekday(date));
}

/** "Hoy", "Ayer" or "Lun 28". */
export function dayLabel(date: string, today: string): string {
  if (date === today) return "Hoy";
  if (date === addDays(today, -1)) return "Ayer";
  const parts = SHORT.formatToParts(atNoon(date));
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value ?? "";
  return `${capitalize(part("weekday").replace(".", ""))} ${part("day")}`;
}

/** "Lunes 12 de enero" */
export function longDay(date: string): string {
  return capitalize(LONG.format(atNoon(date)).replace(",", ""));
}

/** "12 de enero" */
export function dayAndMonth(date: string): string {
  return DAY_AND_MONTH.format(atNoon(date));
}

/** "30 de dic, 16:05" */
export function momentLabel(at: string): string {
  return MOMENT.format(new Date(at));
}
