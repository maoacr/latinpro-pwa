import { type GroupLabelSource, groupShortLabel } from "@/lib/training/scope";

import { addDays, mondayOf } from "./dates";

/*
 * Classes and their attendance (ADR-0013), as the "Asistencia" screens read them. A class
 * is a group on a date at a time; an athlete without status is not marked yet.
 */

export const ATTENDANCE_STATUSES = ["present", "absent"] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

/** What identifies a class in the address, the marks and the database. */
export type ClassRef = { groupId: string; date: string; startsAt: string };

export type ClassAthlete = {
  id: string;
  name: string;
  status: AttendanceStatus | null;
  markedAt: string | null;
  markedBy: string | null;
};

export type AttendanceClass = ClassRef &
  GroupLabelSource & {
    groupName: string;
    coachId: string;
    coachName: string;
    endsAt: string;
    athletes: ClassAthlete[];
  };

export const COACH_ATTENDANCE_PATH = "/entrenador/asistencia";
export const ADMIN_ATTENDANCE_PATH = "/admin/asistencia";
export const CLASS_PARAM = "clase";

export function classKey({ groupId, date, startsAt }: ClassRef): string {
  return `${groupId}_${date}_${startsAt.replace(":", "")}`;
}

export const classHref = (path: string, ref: ClassRef) => `${path}?${CLASS_PARAM}=${classKey(ref)}`;

/** Days before and after today that a screen loads: the coming ones are for a device without signal. */
export const BOARD_DAYS = { before: 6, after: 6 };

/** Longest range of public.attendance_board. */
const MAX_BEFORE = 31 - BOARD_DAYS.after;

export function boardRange(today: string, coachDays: number = BOARD_DAYS.before + 1): { from: string; to: string } {
  const before = Math.min(Math.max(BOARD_DAYS.before, coachDays - 1), MAX_BEFORE);
  return { from: addDays(today, -before), to: addDays(today, BOARD_DAYS.after) };
}

export type ClassSummary = { total: number; present: number; absent: number; marked: number };

export function summarize(athletes: readonly Pick<ClassAthlete, "status">[]): ClassSummary {
  const count = (status: AttendanceStatus) => athletes.filter((athlete) => athlete.status === status).length;
  const present = count("present");
  const absent = count("absent");
  return { total: athletes.length, present, absent, marked: present + absent };
}

/** "Registrada" once every athlete is marked; a class without athletes has nothing to mark. */
export type ClassState = "empty" | "pending" | "recorded";

export function classState(athletes: readonly Pick<ClassAthlete, "status">[]): ClassState {
  if (athletes.length === 0) return "empty";
  return athletes.every((athlete) => athlete.status !== null) ? "recorded" : "pending";
}

/** 11 of 12 → 92. Null without anything to count. */
export function percent(part: number, total: number): number | null {
  return total > 0 ? Math.round((part / total) * 100) : null;
}

/** "Niveles 2 a 5", "Porras"; null when the name of the group already says it. */
export function classScope(item: AttendanceClass): string | null {
  const label = groupShortLabel(item);
  return label === item.groupName ? null : label;
}

/**
 * Whether the class can be marked on `today`: from its own day on and, for a coach, during
 * `coachDays` days (setting attendance_coach_days). Same rule as public.save_attendance.
 */
export type MarkWindow = "open" | "future" | "closed";

export function markWindow(date: string, today: string, coachDays: number | null): MarkWindow {
  if (date > today) return "future";
  if (coachDays !== null && date <= addDays(today, -coachDays)) return "closed";
  return "open";
}

/* -- Coach: a day at a time --------------------------------------------------------- */

/** Today and, newest first, the past days with classes that she can still mark. */
export function coachDates(classes: readonly ClassRef[], today: string, coachDays: number): string[] {
  const past = new Set(
    classes.map(({ date }) => date).filter((date) => date < today && markWindow(date, today, coachDays) === "open"),
  );
  return [today, ...[...past].sort().reverse()];
}

export type ClassHour = { key: string; startsAt: string; endsAt: string; classes: AttendanceClass[] };

/** Classes of a day in one block per time, as in the schedules (L65). */
export function hoursOn(classes: readonly AttendanceClass[], date: string): ClassHour[] {
  const hours = new Map<string, ClassHour>();
  for (const item of classes) {
    if (item.date !== date) continue;
    const key = `${item.startsAt}-${item.endsAt}`;
    const hour = hours.get(key) ?? { key, startsAt: item.startsAt, endsAt: item.endsAt, classes: [] };
    hour.classes.push(item);
    hours.set(key, hour);
  }
  return [...hours.values()].sort((a, b) => a.key.localeCompare(b.key));
}

/* -- Admin: "Hoy", "Ayer", "Esta semana" -------------------------------------------- */

export const PERIODS = [
  { value: "today", label: "Hoy" },
  { value: "yesterday", label: "Ayer" },
  { value: "week", label: "Esta semana" },
] as const;
export type Period = (typeof PERIODS)[number]["value"];

export function inPeriod(date: string, period: Period, today: string): boolean {
  if (period === "today") return date === today;
  if (period === "yesterday") return date === addDays(today, -1);
  return date >= mondayOf(today) && date <= today;
}

/* -- Athlete: her month -------------------------------------------------------------- */

export type AthleteClass = {
  /** Null when the group was deleted: the class stays, but cannot be corrected. */
  groupId: string | null;
  groupName: string;
  date: string;
  startsAt: string;
  status: AttendanceStatus | null;
  markedAt: string | null;
  markedBy: string | null;
};

export type AthleteMonth = {
  /** Classes she pays this month; null without a charge. */
  paidClasses: number | null;
  classes: AthleteClass[];
};

export type LogEntry = {
  id: number;
  athleteName: string;
  from: AttendanceStatus | null;
  to: AttendanceStatus | null;
  markedAt: string;
  markedBy: string | null;
};
