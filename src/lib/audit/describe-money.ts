import { PAYMENT_STATUS_LABELS, type PaymentStatus } from "@/lib/payments/status";

import { type AuditLine, type Describer, type FieldSpec, changeLine, fieldLines, line } from "./lines";
import { type Fields, after, before, row } from "./step";
import { type Format, level, month, name, number, price, text, yesNo } from "./values";

/* Words of payments, charges, plans and prices. */

const PAYMENT_DID: Record<string, string> = {
  "payment.receipt_submitted": "subió un comprobante",
  "payment.confirmed": "confirmó un pago",
  "payment.rejected": "rechazó un comprobante",
  "payment.manual_confirmed": "confirmó un pago sin comprobante",
  "payment.receipt_deleted": "eliminó un comprobante por antigüedad",
};

const paymentStatus: Format = (value) => PAYMENT_STATUS_LABELS[value as PaymentStatus] ?? null;

export const payments: Describer = ([change], context) => {
  const { athlete_id: athlete, from, to, reason, note } = change.details;
  return {
    did: PAYMENT_DID[change.action] ?? "cambió un pago",
    person: athlete,
    lines: [
      changeLine("Estado", paymentStatus(from, context), paymentStatus(to, context)),
      line("Motivo", text(reason, context) ?? text(note, context)),
    ],
  };
};

const CHARGE_FIELDS: readonly FieldSpec[] = [
  ["classes_included", "Clases", number],
  ["total_cop", "Valor", price],
];

export const charges: Describer = ([change], context) => {
  const { athlete_id: athlete, period, reason, note } = change.details;
  return {
    did: change.action === "charge.adjusted" ? "ajustó un cobro" : "creó un cobro a mano",
    person: athlete,
    lines: [
      line("Mes", month(period, context)),
      ...fieldLines(change, CHARGE_FIELDS, context),
      line("Motivo", text(reason, context) ?? text(note, context)),
    ],
  };
};

const PLAN_FIELDS: readonly FieldSpec[] = [
  ["package_id", "Paquete", name],
  ["personalized_qty", "Clases personalizadas", number],
];

export const plans: Describer = (changes, context) => {
  const [change] = changes;
  const { athlete_id: athlete, effective_month: from } = row(change);
  return {
    did: { insert: "eligió un plan", delete: "canceló un cambio de plan" }[change.action] ?? "cambió el plan",
    person: athlete,
    lines: [...fieldLines(change, PLAN_FIELDS, context), line("Desde", month(from, context))],
  };
};

const PACKAGE_FIELDS: readonly FieldSpec[] = [
  ["name", "Nombre", text],
  ["classes_per_month", "Clases al mes", number],
  ["price_cop", "Precio", price],
  ["active", "Activo", yesNo],
];

const created = (action: string, noun: string) =>
  `${{ insert: "creó", delete: "eliminó" }[action] ?? "cambió"} ${noun}`;

export const packages: Describer = ([change], context) => {
  const levelOf = (fields: Fields | null) => fields && level(fields, context);
  const isNew = change.action === "insert";
  return {
    did: created(change.action, "un paquete"),
    about: text(row(change).name, context),
    lines: [
      // The name is already above, unless it is what changed.
      ...fieldLines(change, isNew ? PACKAGE_FIELDS.slice(1) : PACKAGE_FIELDS, context),
      isNew ? line("Nivel", levelOf(after(change))) : changeLine("Nivel", levelOf(before(change)), levelOf(row(change))),
    ],
  };
};

const BUNDLE_FIELDS: readonly FieldSpec[] = [
  ["quantity", "Clases", number],
  ["price_cop", "Precio", price],
  ["active", "Activo", yesNo],
];

export const bundles: Describer = ([change], context) => ({
  did: created(change.action, "un paquete de personalizadas"),
  about: `${String(row(change).quantity)} clases`,
  lines: fieldLines(change, change.action === "insert" ? BUNDLE_FIELDS.slice(1) : BUNDLE_FIELDS, context),
});

export const unitPrice: Describer = ([change], context) => ({
  did: "cambió el precio de la clase personalizada",
  lines: fieldLines(change, [["value", "Precio", price]], context),
});

const BREB_FIELDS: readonly FieldSpec[] = [
  ["label", "Nombre", text],
  ["key", "Llave", text],
  ["account_holder", "Titular", text],
  ["active", "Activa", yesNo],
];

/** Where the athletes pay: every value is here, because a wrong key sends the money somewhere else. */
export const brebKeys: Describer = (changes, context) => {
  const [change] = changes;
  const verb = { insert: "agregó", delete: "eliminó" }[change.action] ?? "cambió";
  return {
    did: changes.length === 1 ? `${verb} una llave Bre-B` : `${verb} ${changes.length} llaves Bre-B`,
    about: changes.length === 1 && change.action === "update" ? text(row(change).label, context) : null,
    lines: changes.flatMap((item): (AuditLine | null)[] => fieldLines(item, BREB_FIELDS, context)),
  };
};
