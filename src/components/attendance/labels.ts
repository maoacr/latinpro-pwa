import type { AttendanceClass, AttendanceStatus } from "@/lib/attendance/classes";
import { classScope } from "@/lib/attendance/classes";
import { dayLabel } from "@/lib/attendance/dates";
import type { RejectReason } from "@/lib/attendance/marks";
import { athleteCount } from "@/lib/groups/blocks";

/* Texts of the attendance screens, as in the artboards where they have them. */

/** What to mark: "Asiste / No asiste". */
export const CHOICE_LABEL: Record<AttendanceStatus, string> = { present: "Asiste", absent: "No asiste" };
/** What stands in a class: "Presente / Ausente". */
export const STATUS_LABEL: Record<AttendanceStatus, string> = { present: "Presente", absent: "Ausente" };
/** What she did, in the profile of an athlete: "Asistió / No asistió". */
export const HISTORY_LABEL: Record<AttendanceStatus, string> = { present: "Asistió", absent: "No asistió" };

export const UNMARKED = "Sin marcar";
export const PENDING = "Pendiente";
export const RECORDED = "Registrada";
export const UNSAVED = "Sin guardar";
export const TO_SYNC = "Pendiente de sincronizar";

/** "Nivel 2 tarde · 16:00" */
export const classTitle = (item: Pick<AttendanceClass, "groupName" | "startsAt">) =>
  `${item.groupName} · ${item.startsAt}`;

/** "Hoy · Nivel 2 · 12 deportistas" */
export function classMeta(item: AttendanceClass, today: string): string {
  return [dayLabel(item.date, today), classScope(item), athleteCount(item.athletes.length)].filter(Boolean).join(" · ");
}

export function leaveText(changes: number): string {
  return changes === 1
    ? "Tienes 1 cambio de asistencia sin guardar."
    : `Tienes ${changes} cambios de asistencia sin guardar.`;
}

export function toSyncText(count: number): string {
  return count === 1 ? "1 registro pendiente de sincronizar" : `${count} registros pendientes de sincronizar`;
}

/** Why the server did not take a mark, and what to do. */
export function rejectText(reason: RejectReason, name: string): string {
  switch (reason) {
    case "not_in_group":
      return `${name} no estaba en este grupo ese día.`;
    case "out_of_window":
      return `La clase está fuera del plazo para marcar a ${name}. La administración puede corregirla.`;
    case "no_class":
      return "Esa clase ya no está en el horario del grupo.";
    case "forbidden":
      return "Ya no tienes a cargo este grupo.";
  }
}
