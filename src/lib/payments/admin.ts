/*
 * Admin "Pagos" view logic (P4a / S4; ADR-0012, ADR-0037, docs L61).
 *
 * - Tabs Por confirmar / Confirmados / Rechazados, a month filter (charge period) and an
 *   overdue filter (pending payments past the due day, the same "Vencido" as the athlete).
 * - Rejection: a quick reason ("Monto incorrecto | Ilegible | No llegó | Otro") plus a
 *   mandatory written reason, which the athlete sees.
 * - Manual payment: mandatory note (ADR-0037).
 */

import { PAGE_SIZE, parseShown } from "@/lib/navigation/shown";

import { chargeDetailLabel, shortDate } from "./athlete";
import type { DueDays } from "./due-days";
import type { PaymentStatus } from "./status";

export type AdminTab = "to_confirm" | "confirmed" | "rejected";

export type AdminFilters = { tab: AdminTab; month: string | null; overdue: boolean; shown: number };

const TAB_PARAM: Record<AdminTab, string> = {
  to_confirm: "por-confirmar",
  confirmed: "confirmados",
  rejected: "rechazados",
};

export const ADMIN_PAYMENTS_PATH = "/admin/pagos";

type Params = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export function parseAdminFilters(params: Params): AdminFilters {
  const tabParam = first(params.tab);
  const tab =
    (Object.entries(TAB_PARAM).find(([, value]) => value === tabParam)?.[0] as AdminTab | undefined) ??
    "to_confirm";
  const mes = first(params.mes);
  const month = mes && /^\d{4}-(0[1-9]|1[0-2])$/.test(mes) ? `${mes}-01` : null;
  return { tab, month, overdue: first(params.vencidos) === "1", shown: parseShown(first(params.ver)) };
}

/** URL of the inbox with `change` applied to the current filters; another list starts from its top. */
export function adminPaymentsHref(filters: AdminFilters, change: Partial<AdminFilters>): string {
  const next = { ...filters, shown: PAGE_SIZE, ...change };
  const query = new URLSearchParams();
  if (next.tab !== "to_confirm") query.set("tab", TAB_PARAM[next.tab]);
  if (next.month) query.set("mes", next.month.slice(0, 7));
  if (next.overdue) query.set("vencidos", "1");
  if (next.shown > PAGE_SIZE) query.set("ver", String(next.shown));
  const text = query.toString();
  return text ? `${ADMIN_PAYMENTS_PATH}?${text}` : ADMIN_PAYMENTS_PATH;
}

const MONTH = new Intl.DateTimeFormat("es-CO", { month: "long", timeZone: "UTC" });
const monthName = (period: string) => MONTH.format(new Date(`${period}T00:00:00Z`));

export type RowKind = "to_confirm" | "confirmed" | "rejected" | "overdue";

/** "Pago de enero · comprobante recibido" and its confirmed / rejected / overdue forms. */
export function rowDetail(row: { kind: RowKind; period: string; at: string | null }): string {
  const month = `Pago de ${monthName(row.period)}`;
  if (row.kind === "to_confirm") return `${month} · comprobante recibido`;
  if (row.kind === "overdue") return `${month} · vencido`;
  const verb = row.kind === "confirmed" ? "confirmado" : "rechazado";
  return row.at ? `${month} · ${verb} el ${shortDate(row.at)}` : `${month} · ${verb}`;
}

export const QUICK_REASONS = ["Monto incorrecto", "Ilegible", "No llegó", "Otro"] as const;
export type QuickReason = (typeof QUICK_REASONS)[number];

/** Longest rejection reason or manual payment note, including the quick-reason prefix. */
export const ADMIN_TEXT_MAX = 500;

export const REJECT_REASON_REQUIRED = "Escribe un motivo para rechazar el pago.";
export const MANUAL_NOTE_REQUIRED = "Escribe el motivo del pago manual.";

export const MANUAL_WARNING =
  "Vas a confirmar este pago sin comprobante de la deportista. Quedará registrado quién lo confirmó y el motivo.";

export function rejectReasonError(text: string): string | null {
  return text.trim() ? null : REJECT_REASON_REQUIRED;
}

/** "Ilegible: no se ve el monto"; "Otro" or no quick reason keeps only the text. */
export function composeRejectReason(quick: QuickReason | null, text: string): string {
  const reason = text.trim();
  return quick && quick !== "Otro" ? `${quick}: ${reason}` : reason;
}

export function manualNoteError(text: string): string | null {
  return text.trim() ? null : MANUAL_NOTE_REQUIRED;
}

const LONG_DATE = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "long", timeZone: "America/Bogota" });

/** Line of a month in the athlete profile Pagos tab ("Admin · movil · deportista ficha pagos"). */
export function profilePaymentDetail(
  payment: {
    status: PaymentStatus;
    period: string;
    confirmedAt: string | null;
    classesIncluded?: number | null;
    dueOn?: string | null;
  },
  dueDays: DueDays,
): string {
  if (payment.status === "confirmed") {
    return payment.confirmedAt ? `Confirmado el ${LONG_DATE.format(new Date(payment.confirmedAt))}` : "Confirmado";
  }
  if (payment.status === "to_confirm") return "Comprobante recibido · por confirmar";
  return chargeDetailLabel(payment, dueDays);
}

/** The oldest month still open (pending or to confirm): where "Registrar pago manual" applies. */
export function manualPaymentTarget<T extends { status: PaymentStatus; period: string }>(
  payments: readonly T[],
): T | null {
  return (
    [...payments].filter((payment) => payment.status !== "confirmed").sort((a, b) => a.period.localeCompare(b.period))[0] ??
    null
  );
}
