/*
 * Athlete "Pagos" view logic (P3 / S3, ADR-0012, ADR-0014, ADR-0034, docs L60).
 *
 * - "Vencido" is a display label only (L60): a pending payment (no receipt sent) once the
 *   Bogotá date is past the due day (setting payment_due_end_day) of its charge month.
 *   No surcharge, block or notice. A first-month charge (ADR-0037 L64) has its own due
 *   date, 5 days after it was created (monthly_charges.due_on).
 * - History rows come from payment_events: one per confirmation (normal or manual) and
 *   one per rejection, with the rejection reason (ADR-0036: "Rechazado" is not a month
 *   status, the payment returns to Pendiente).
 * - Receipts: JPG, PNG, WebP or PDF; images are re-encoded in the browser to WebP within
 *   MAX_IMAGE_DIMENSION, which drops EXIF/GPS (ADR-0014).
 */

import { lastDayOf, monthClassesLabel } from "./first-month";
import { PAYMENTS_TIME_ZONE } from "./month";
import { PAYMENT_STATUS_LABELS, type PaymentStatus } from "./status";

/** Badge colors of the design: Pendiente neutral, Por confirmar award, Pagado (Confirmado)
 *  cyan, Rechazado and Vencido red. */
export type BadgeTone = "neutral" | "award" | "info" | "danger";

export type PaymentBadge = { label: string; tone: BadgeTone };

export type PaymentRef = {
  status: PaymentStatus;
  period: string;
  /** Classes of a first-month charge; null or missing for a monthly plan. */
  classesIncluded?: number | null;
  /** Last day to pay a first-month charge (YYYY-MM-DD); null or missing for a monthly plan. */
  dueOn?: string | null;
};

export const OVERDUE_LABEL = "Vencido";

/** Last day to pay a charge (YYYY-MM-DD): its own, or the due day of its month. */
export function dueDay({ period, dueOn }: Pick<PaymentRef, "period" | "dueOn">, dueEndDay: number): string {
  if (dueOn) return dueOn;
  const day = `${period.slice(0, 7)}-${String(dueEndDay).padStart(2, "0")}`;
  const lastDay = lastDayOf(period);
  return day < lastDay ? day : lastDay;
}

/** Pending and past its due day (Bogotá). */
export function isOverdue(payment: PaymentRef, now: Date, dueEndDay: number): boolean {
  return payment.status === "pending" && bogotaToday(now) > dueDay(payment, dueEndDay);
}

const TONES: Record<PaymentStatus, BadgeTone> = {
  pending: "neutral",
  to_confirm: "award",
  confirmed: "info",
};

export function paymentBadge(payment: PaymentRef, now: Date, dueEndDay: number): PaymentBadge {
  if (isOverdue(payment, now, dueEndDay)) return { label: OVERDUE_LABEL, tone: "danger" };
  return { label: PAYMENT_STATUS_LABELS[payment.status], tone: TONES[payment.status] };
}

/** Bogotá date of `now`, YYYY-MM-DD (latest payment date she can give). */
export function bogotaToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: PAYMENTS_TIME_ZONE }).format(now);
}

/** "2031-03" from a URL segment as its month YYYY-MM-01, or null. */
export function periodFromSegment(segment: string): string | null {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(segment) ? `${segment}-01` : null;
}

const MONTH = new Intl.DateTimeFormat("es-CO", { month: "long", timeZone: "UTC" });

/** "Vence el 5 de enero". */
export function dueDateLabel(period: string, dueEndDay: number): string {
  return `Vence el ${dueEndDay} de ${MONTH.format(new Date(`${period}T00:00:00Z`))}`;
}

/** Line under a charge: "Vence el 5 de enero", or "5 clases de enero · Vence el 21 de enero". */
export function chargeDetailLabel(charge: Omit<PaymentRef, "status">, dueEndDay: number): string {
  if (!charge.dueOn) return dueDateLabel(charge.period, dueEndDay);
  const due = dueDateLabel(charge.dueOn, Number(charge.dueOn.slice(8, 10)));
  return charge.classesIncluded ? `${monthClassesLabel(charge.classesIncluded, charge.period)} · ${due}` : due;
}

const SHORT = new Intl.DateTimeFormat("es-CO", {
  day: "2-digit",
  month: "short",
  timeZone: PAYMENTS_TIME_ZONE,
});

/** "03 de nov." in Bogotá. */
export function shortDate(iso: string): string {
  const parts = SHORT.formatToParts(new Date(iso));
  // es-CO ignores day: "2-digit"; the history rows of the design write "03".
  const day = (parts.find((part) => part.type === "day")?.value ?? "").padStart(2, "0");
  const month = (parts.find((part) => part.type === "month")?.value ?? "").replace(/\.$/, "");
  return `${day} de ${month}.`;
}

const DATE_TIME = new Intl.DateTimeFormat("es-CO", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: PAYMENTS_TIME_ZONE,
});

/** "27 dic, 3:12 p. m." in Bogotá (timeline of a payment). */
export function dateTime(iso: string): string {
  return DATE_TIME.format(new Date(iso)).replace(/\./, "").replace(/ de /, " ");
}

export type PaymentEvent = {
  paymentId: string;
  period: string;
  action: string;
  at: string;
  reason: string | null;
};

export type HistoryFilter = "all" | "confirmed" | "rejected";

export type HistoryRow = {
  id: string;
  paymentId: string;
  period: string;
  kind: "confirmed" | "rejected";
  at: string;
  reason: string | null;
};

/** Confirmations and rejections, newest first. */
export function historyRows(events: readonly PaymentEvent[], filter: HistoryFilter): HistoryRow[] {
  const rows: HistoryRow[] = [];
  for (const event of events) {
    const kind =
      event.action === "rejected"
        ? "rejected"
        : event.action === "confirmed" || event.action === "manual_confirmed"
          ? "confirmed"
          : null;
    if (!kind || (filter !== "all" && filter !== kind)) continue;
    rows.push({
      id: `${event.paymentId}-${event.at}`,
      paymentId: event.paymentId,
      period: event.period,
      kind,
      at: event.at,
      reason: kind === "rejected" ? event.reason : null,
    });
  }
  return rows.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}

export const RECEIPT_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;

export const RECEIPT_TYPE_ERROR = "El comprobante debe ser una imagen JPG o PNG, o un PDF.";

export function receiptTypeError(type: string): string | null {
  return (RECEIPT_TYPES as readonly string[]).includes(type) ? null : RECEIPT_TYPE_ERROR;
}

/** Longest side of a compressed receipt image, in pixels. */
export const MAX_IMAGE_DIMENSION = 2000;

export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/** "{uid}/2031-01-{unique}.webp": her own folder (receipts_insert_own), never overwritten. */
export function receiptObjectName(userId: string, period: string, type: string, unique: string): string {
  return `${userId}/${period.slice(0, 7)}-${unique}.${EXTENSIONS[type] ?? "bin"}`;
}

/** An object directly in her receipts folder, "{uid}/{name}" (no nesting, no traversal). */
export function isOwnReceiptPath(userId: string, path: string): boolean {
  const name = path.startsWith(`${userId}/`) ? path.slice(userId.length + 1) : "";
  return /^[\w.-]+$/.test(name) && !name.includes("..");
}
