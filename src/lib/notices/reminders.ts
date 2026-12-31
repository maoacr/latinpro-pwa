import { longDay } from "@/lib/attendance/dates";

import type { ReminderKind } from "./data";
import { type NoticeContent, lowerFirst, monthsOf } from "./notice";
import { REMINDERS_PATH } from "./paths";

/* Words and addresses of "Recordatorios", the history of the admin (ADR-0036). */

const CLASS_TAB = "clase";

type Params = Record<string, string | string[] | undefined>;

export function parseReminderParams({ tipo, pagina }: Params): { kind: ReminderKind; page: number } {
  const page = Number(pagina);
  return {
    kind: tipo === CLASS_TAB ? "class_reminder" : "payment_due",
    page: Number.isInteger(page) && page >= 1 && page <= 1000 ? page : 1,
  };
}

export function remindersHref(kind: ReminderKind, page = 1): string {
  const params = new URLSearchParams();
  if (kind === "class_reminder") params.set("tipo", CLASS_TAB);
  if (page > 1) params.set("pagina", String(page));
  return params.size ? `${REMINDERS_PATH}?${params}` : REMINDERS_PATH;
}

/** "Pago de enero", "Pagos de diciembre y enero", "Clase del viernes 8 de enero, 16:00" */
export function reminderSubject(content: NoticeContent): string {
  if (content.kind === "payment_due") {
    const { periods } = content.data;
    return `${periods.length === 1 ? "Pago" : "Pagos"} de ${monthsOf(periods)}`;
  }
  if (content.kind === "class_reminder") {
    return `Clase del ${lowerFirst(longDay(content.data.date))}, ${content.data.startsAt}`;
  }
  return "Recordatorio";
}
