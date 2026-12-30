import { addDays, isoWeekday } from "@/lib/attendance/dates";

/*
 * Public holidays of Colombia, to offer them to the admin: the app never closes a day on
 * its own (ADR-0038). Ley 51 de 1983 fixes the dates and moves most of them to the next
 * Monday; Ley 2578 de 2026 adds July 9 from 2026 on.
 */

export type Holiday = { date: string; name: string };

/** Same day every year. */
const FIXED: ReadonlyArray<readonly [monthDay: string, name: string]> = [
  ["01-01", "Año Nuevo"],
  ["05-01", "Día del Trabajo"],
  ["07-20", "Día de la Independencia"],
  ["08-07", "Batalla de Boyacá"],
  ["12-08", "Inmaculada Concepción"],
  ["12-25", "Navidad"],
];

/** Moved to the next Monday unless they already are one. */
const MOVED: ReadonlyArray<readonly [monthDay: string, name: string, since?: number]> = [
  ["01-06", "Día de los Reyes Magos"],
  ["03-19", "Día de San José"],
  ["06-29", "San Pedro y San Pablo"],
  ["07-09", "Virgen de Chiquinquirá", 2026],
  ["08-15", "Asunción de la Virgen"],
  ["10-12", "Día de la Raza"],
  ["11-01", "Todos los Santos"],
  ["11-11", "Independencia de Cartagena"],
];

/** Days after Easter Sunday, already moved to Monday where the law does. */
const EASTER: ReadonlyArray<readonly [days: number, name: string]> = [
  [-3, "Jueves Santo"],
  [-2, "Viernes Santo"],
  [43, "Ascensión del Señor"],
  [64, "Corpus Christi"],
  [71, "Sagrado Corazón de Jesús"],
];

/** Easter Sunday of the Gregorian calendar (Meeus, Jones and Butcher). */
function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

const nextMonday = (date: string) => addDays(date, (8 - isoWeekday(date)) % 7);

/** Holidays of a year, in order. */
export function colombianHolidays(year: number): Holiday[] {
  const easter = easterSunday(year);
  return [
    ...FIXED.map(([monthDay, name]) => ({ date: `${year}-${monthDay}`, name })),
    ...MOVED.filter(([, , since]) => since === undefined || year >= since).map(([monthDay, name]) => ({
      date: nextMonday(`${year}-${monthDay}`),
      name,
    })),
    ...EASTER.map(([days, name]) => ({ date: addDays(easter, days), name })),
  ].sort((a, b) => a.date.localeCompare(b.date));
}

/** Holidays from `today` on, during `days` days. */
export function upcomingHolidays(today: string, days: number): Holiday[] {
  const until = addDays(today, days);
  const year = Number(today.slice(0, 4));
  return [...colombianHolidays(year), ...colombianHolidays(year + 1)].filter(
    ({ date }) => date >= today && date <= until,
  );
}
