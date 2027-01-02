import type { AttendanceStatus } from "@/lib/attendance/classes";
import { addDays, dayLabel, longDay } from "@/lib/attendance/dates";
import { monthName } from "@/lib/plans/plan-choice";

/*
 * Personalized classes (ADR-0013, ADR-0037, ADR-0038) as the screens read them, and the
 * words they share. The rules live in the database: here they are only told.
 */

export type PersonalizedClass = {
  id: string;
  athleteId: string;
  athleteName: string;
  /** Null, both, while the academy has not assigned anybody (L109). */
  coachId: string | null;
  coachName: string | null;
  /** "YYYY-MM-DD" and "HH:MM", local (Bogotá). */
  date: string;
  startsAt: string;
  endsAt: string;
  status: "scheduled" | "cancelled";
  attendance: AttendanceStatus | null;
  /** "YYYY-MM-DD HH:MM" where it was before its last move. */
  movedFrom: string | null;
  cancelReason: string | null;
  cancelledByAthlete: boolean;
  /** Whether whoever reads it can still move or cancel it. */
  canChange: boolean;
  /** Hours before it until when its athlete can: the ones of its booking, or fewer. */
  noticeHours: number;
};

/** Counters of the month: purchased + carriedIn = scheduled + available. */
export type PersonalizedSummary = {
  /** "YYYY-MM-01" */
  month: string;
  purchased: number;
  carriedIn: number;
  /** Taken and missed included. */
  scheduled: number;
  taken: number;
  missed: number;
  available: number;
  /** This month and the next together: a returned class counts once. */
  bookable: number;
};

/** What she can book: this month and the next. */
export type Credits = {
  /** In each month: a returned class shows in both. */
  months: Array<{ month: string; available: number }>;
  /** In both together. */
  bookable: number;
};

export type AthleteWithCredits = { id: string; name: string; available: number };

/** The hour someone picks. `overLimit`: an admin who saw it full and books it anyway. */
export type ChosenHour = { date: string; startsAt: string; overLimit?: boolean };

/* -- Words ---------------------------------------------------------------------------- */

export const count = (total: number, one: string, many: string) => `${total} ${total === 1 ? one : many}`;

export const classCount = (total: number) => count(total, "clase", "clases");

/** "Hoy", "Mañana" or "Viernes 8 de enero". */
export function relativeDay(date: string, today: string): string {
  if (date === addDays(today, 1)) return "Mañana";
  return date === today ? dayLabel(date, today) : longDay(date);
}

/** "Viernes 8 de enero · 16:00 a 17:00" */
export function whenLabel({ date, startsAt, endsAt }: Pick<PersonalizedClass, "date" | "startsAt" | "endsAt">, today: string): string {
  return `${relativeDay(date, today)} · ${startsAt} a ${endsAt}`;
}

/** "Antes: viernes 8 de enero · 16:00"; null if it was never moved. */
export function movedLabel(movedFrom: string | null): string | null {
  if (!movedFrom) return null;
  const [date, time] = movedFrom.split(" ");
  const day = longDay(date);
  return `Antes: ${day.charAt(0).toLowerCase()}${day.slice(1)} · ${time}`;
}

/** What a class without a coach says to everybody: the academy assigns one (L109). */
export const NO_COACH = "Entrenador por asignar";

/** "Con Laura Pérez" or "Entrenador por asignar" */
export const withCoach = ({ coachName }: Pick<PersonalizedClass, "coachName">) => (coachName ? `Con ${coachName}` : NO_COACH);

/** "Clase personalizada · con Laura Pérez" or "Clase personalizada · entrenador por asignar" */
export const personalizedLine = ({ coachName }: Pick<PersonalizedClass, "coachName">) =>
  `Clase personalizada · ${coachName ? `con ${coachName}` : "entrenador por asignar"}`;

/** Whether an admin still has to assign somebody. */
export const needsCoach = ({ status, coachId, attendance }: Pick<PersonalizedClass, "status" | "coachId" | "attendance">) =>
  status === "scheduled" && coachId === null && attendance === null;

/** Coming classes that wait for a coach, and the day of the first one. */
export type WithoutCoach = { count: number; first: string | null };

export type StateTone = "info" | "neutral" | "danger" | "award";

/** "Agendada", "Tomada", "No asistió", "Cancelada" or "Sin marcar" once its day passed. */
export function classState(
  { status, attendance, date }: Pick<PersonalizedClass, "status" | "attendance" | "date">,
  today: string,
): { label: string; tone: StateTone } {
  if (status === "cancelled") return { label: "Cancelada", tone: "danger" };
  if (attendance === "present") return { label: "Tomada", tone: "info" };
  if (attendance === "absent") return { label: "No asistió", tone: "danger" };
  return date < today ? { label: "Sin marcar", tone: "award" } : { label: "Agendada", tone: "neutral" };
}

/** The same for an admin, who reads first that nobody gives it yet. */
export function adminClassState(
  item: Pick<PersonalizedClass, "status" | "attendance" | "date" | "coachId">,
  today: string,
): { label: string; tone: StateTone } {
  return needsCoach(item) ? { label: "Sin entrenador", tone: "award" } : classState(item, today);
}

/** Why a class was cancelled, for whoever reads it. */
export function cancelText({ cancelledByAthlete, cancelReason }: Pick<PersonalizedClass, "cancelledByAthlete" | "cancelReason">): string {
  if (cancelledByAthlete) return "La canceló la deportista.";
  return cancelReason ? `Motivo: ${cancelReason}` : "La canceló la academia.";
}

const time = (item: Pick<PersonalizedClass, "date" | "startsAt">) => `${item.date} ${item.startsAt}`;

/** The coming ones first to last, and the ones that passed or were cancelled last to first. */
export function splitClasses<T extends Pick<PersonalizedClass, "date" | "startsAt" | "status">>(classes: readonly T[], today: string) {
  const isUpcoming = (item: T) => item.status === "scheduled" && item.date >= today;
  return {
    upcoming: classes.filter(isUpcoming).sort((a, b) => time(a).localeCompare(time(b))),
    past: classes.filter((item) => !isUpcoming(item)).sort((a, b) => time(b).localeCompare(time(a))),
  };
}

/** Classes the academy took away and whose day has not passed: what the athlete must know. */
export function academyCancellations(classes: readonly PersonalizedClass[], today: string): PersonalizedClass[] {
  return classes.filter((item) => item.status === "cancelled" && !item.cancelledByAthlete && item.date >= today);
}

/** The same for her coach, who did not cancel any herself: also the ones the athlete took away. */
export function coachCancellations(classes: readonly PersonalizedClass[], today: string): PersonalizedClass[] {
  return classes.filter((item) => item.status === "cancelled" && item.date >= today);
}

/** What someone can still book: "3 clases para enero y 1 para febrero", or "1 clase entre enero y febrero". */
export function creditsLabel({ months, bookable }: Credits): string | null {
  const open = months.filter(({ available }) => available > 0);
  if (open.length === 0) return null;
  const [first, second] = open;
  if (second && first.available + second.available > bookable) {
    return `${classCount(bookable)} entre ${monthName(first.month)} y ${monthName(second.month)}`;
  }
  const start = `${classCount(first.available)} para ${monthName(first.month)}`;
  return second ? `${start} y ${second.available} para ${monthName(second.month)}` : start;
}

/** Days of the lists: what can be booked (this month and the next) and what happened lately. */
export function listRange(today: string): { from: string; to: string } {
  return { from: addDays(today, -90), to: addDays(today, 62) };
}

/* -- Booking -------------------------------------------------------------------------- */

/** "15:00" + 60 → "16:00" */
export function endOf(startsAt: string, minutes: number): string {
  const [hour, minute] = startsAt.split(":").map(Number);
  const total = hour * 60 + minute + minutes;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export type BookingStatus =
  | "saved"
  | "unavailable"
  | "full"
  | "too_late"
  | "no_credits"
  | "cancelled"
  | "marked"
  | "out_of_window"
  | "changed"
  | "coach_busy"
  | "coach_unavailable"
  | "forbidden"
  | "error";

export type BookingResult = { status: BookingStatus; classId?: string };
export type BookAction = (pick: ChosenHour) => Promise<BookingResult>;
/** `was`: the coach the admin saw. Null takes the coach out. */
export type AssignCoachAction = (coachId: string | null, was: string | null) => Promise<BookingResult>;
export type CancelAction = (reason: string) => Promise<BookingResult>;
export type MarkAction = (status: AttendanceStatus) => Promise<BookingResult>;

export const CANCEL_REASON_MAX = 200;

/** What a refused booking, move, cancellation or mark says. */
export function bookingMessage(status: Exclude<BookingStatus, "saved">, noticeHours: number): string {
  switch (status) {
    case "unavailable":
      return "Esa hora ya no está libre. Elige otra.";
    case "full":
      return "Esa hora ya se llenó. Elige otra.";
    case "too_late":
      return `Los cambios se hacen mínimo ${count(noticeHours, "hora", "horas")} antes. Escríbele a la academia.`;
    case "no_credits":
      return "No hay clases personalizadas disponibles para ese mes.";
    case "cancelled":
      return "Esta clase ya estaba cancelada.";
    case "marked":
      return "Esta clase ya tiene asistencia y no se puede cambiar.";
    case "out_of_window":
      return "Esta clase no se puede marcar hoy.";
    case "changed":
      return "Alguien más cambió el entrenador de esta clase. Mira quién quedó y elige de nuevo.";
    case "coach_busy":
      return "Ese entrenador ya tiene otra clase personalizada a esa hora. Elige otro.";
    case "coach_unavailable":
      return "Ese entrenador ya no está activo. Elige otro.";
    case "forbidden":
      return "No tienes permiso para cambiar esta clase.";
    case "error":
      return "No pudimos guardar el cambio. Inténtalo de nuevo.";
  }
}
