/*
 * Payment status machine (ADR-0012, ADR-0037). Same guards as the SQL functions
 * submit_payment_receipt, confirm_payment, reject_payment and confirm_manual_payment,
 * checked in the same order: role, required text, current status. A manual confirmation
 * is allowed from pending or to_confirm (ADR-0037 L57).
 */

export type PaymentStatus = "pending" | "to_confirm" | "confirmed";
export type PaymentAction = "submit_receipt" | "confirm" | "reject" | "confirm_manual";
export type PaymentActor = "athlete" | "admin" | "coach";

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: "Pendiente",
  to_confirm: "Por confirmar",
  confirmed: "Confirmado",
};

export type TransitionError = "forbidden" | "invalid_status" | "reason_required" | "note_required";

export type TransitionResult =
  | { ok: true; to: PaymentStatus; manual: boolean }
  | { ok: false; error: TransitionError };

type Rule = {
  actor: PaymentActor;
  from: readonly PaymentStatus[];
  to: PaymentStatus;
  manual: boolean;
  textError?: TransitionError;
};

const RULES: Record<PaymentAction, Rule> = {
  submit_receipt: { actor: "athlete", from: ["pending"], to: "to_confirm", manual: false },
  confirm: { actor: "admin", from: ["to_confirm"], to: "confirmed", manual: false },
  reject: { actor: "admin", from: ["to_confirm"], to: "pending", manual: false, textError: "reason_required" },
  confirm_manual: {
    actor: "admin",
    from: ["pending", "to_confirm"],
    to: "confirmed",
    manual: true,
    textError: "note_required",
  },
};

export function transition(
  from: PaymentStatus,
  action: PaymentAction,
  { actor, text }: { actor: PaymentActor; text?: string | null },
): TransitionResult {
  const rule = RULES[action];
  if (actor !== rule.actor) return { ok: false, error: "forbidden" };
  if (rule.textError && !text?.trim()) return { ok: false, error: rule.textError };
  if (!rule.from.includes(from)) return { ok: false, error: "invalid_status" };
  return { ok: true, to: rule.to, manual: rule.manual };
}
