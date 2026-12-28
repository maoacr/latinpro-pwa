/*
 * Status reasons of "Inactiva" and "Retirada" (S10; ADR-0036, log L54): a fixed list;
 * "Otro" carries free text (profiles.status_reason). Mirrors the database enum
 * public.status_reason_kind.
 */

export const STATUS_REASON_KINDS = ["injury", "city_change", "economic", "academy_change", "other"] as const;
export type StatusReasonKind = (typeof STATUS_REASON_KINDS)[number];

export const STATUS_REASON_LABEL: Record<StatusReasonKind, string> = {
  injury: "Lesión",
  city_change: "Cambio de ciudad",
  economic: "Motivos económicos",
  academy_change: "Cambio de academia",
  other: "Otro",
};

export const NO_STATUS_REASON = "Sin motivo registrado";

export function isStatusReasonKind(value: unknown): value is StatusReasonKind {
  return typeof value === "string" && (STATUS_REASON_KINDS as readonly string[]).includes(value);
}

/** Readable reason: the label of a listed reason, the free text of "Otro". */
export function statusReasonText(kind: StatusReasonKind | null, text: string | null): string {
  if (kind === "other") return text?.trim() || STATUS_REASON_LABEL.other;
  if (kind) return STATUS_REASON_LABEL[kind];
  return text?.trim() || NO_STATUS_REASON;
}
