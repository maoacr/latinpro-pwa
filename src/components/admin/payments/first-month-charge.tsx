"use client";

import { AlertDialog } from "radix-ui";
import { useId, useState } from "react";

import { shellDangerText } from "@/components/app-shell/shell-styles";
import { fieldControl, fieldLabel, secondaryButton } from "@/components/onboarding/styles";
import { ADMIN_TEXT_MAX } from "@/lib/payments/admin";
import type { AdminPaymentResult } from "@/lib/payments/admin-data";
import { type ChargeFormErrors, type ChargeFormValues, parseChargeForm } from "@/lib/payments/charge-form";
import { type PackagePrice, proratedAmountCop } from "@/lib/payments/first-month";

import { ErrorText, Sheet, SheetButtons, sheetText, useSheetSubmit } from "./action-sheet";

/*
 * First-month charge by the admin (P5 / S5; ADR-0037 L58, L59), with the sheet of "pagos
 * rechazar" (no artboard):
 *
 * - "Ajustar cobro" corrects the classes or the amount of a pending first-month charge.
 *   Changing the classes suggests their price with the package she chose; the admin can
 *   still write another amount.
 * - "Crear cobro del primer mes" writes the charge the system could not compute.
 *
 * Both need a reason, which stays in the audit log.
 */

export const CHARGE_STALE = "Este cobro ya cambió. Recarga la página.";
export const CHARGE_INPUT = "Revisa las clases, el valor y el motivo.";
export const CHARGE_FORBIDDEN = "No tienes permiso para cambiar este cobro.";
export const CHARGE_ERROR = "No pudimos guardar el cobro. Inténtalo de nuevo.";

const COPY = {
  adjust: {
    trigger: "Ajustar cobro",
    title: "Ajustar cobro del primer mes",
    text: "La deportista verá el nuevo valor. Quedará registrado quién lo cambió y el motivo.",
    submit: "Guardar ajuste",
    success: "Cobro ajustado",
  },
  create: {
    trigger: "Crear cobro del primer mes",
    title: "Crear cobro del primer mes",
    text: "Úsalo si el sistema no pudo calcularlo. La deportista verá el pago pendiente.",
    submit: "Crear cobro",
    success: "Cobro creado",
  },
} as const;

function errorFor({ status }: AdminPaymentResult): string {
  if (status === "invalid_input") return CHARGE_INPUT;
  if (status === "invalid" || status === "not_found") return CHARGE_STALE;
  if (status === "forbidden") return CHARGE_FORBIDDEN;
  return CHARGE_ERROR;
}

export type FirstMonthChargeButtonProps = {
  kind: keyof typeof COPY;
  /** "Pago de enero". */
  summary: string;
  /** Current classes and amount of the charge; missing when it is new. */
  current?: { classes: number; amountCop: number };
  /** Package frozen on the charge, to suggest the price of other classes. */
  plan?: PackagePrice | null;
  returnHref: string;
  action: (values: ChargeFormValues) => Promise<AdminPaymentResult>;
};

export function FirstMonthChargeButton({ kind, summary, current, plan, returnHref, action }: FirstMonthChargeButtonProps) {
  const copy = COPY[kind];
  const initial: ChargeFormValues = {
    classes: current ? String(current.classes) : "",
    amount: current ? String(current.amountCop) : "",
    reason: "",
  };
  const id = useId();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<ChargeFormErrors>({});
  const { pending, error, setError, submit } = useSheetSubmit({
    success: copy.success,
    errorFor,
    returnHref,
    onSaved: () => setOpen(false),
  });

  function changeOpen(next: boolean) {
    if (pending) return;
    // Opens with the charge as it is now, also after a previous adjustment.
    setValues(initial);
    setErrors({});
    setError(null);
    setOpen(next);
  }

  function update(field: keyof ChargeFormValues, value: string) {
    setValues((existing) => {
      const next = { ...existing, [field]: value };
      if (field === "classes" && plan && /^[1-9]\d?$/.test(value)) {
        next.amount = String(proratedAmountCop(plan, Number(value)));
      }
      return next;
    });
    setErrors((existing) => ({ ...existing, [field]: undefined }));
  }

  function save() {
    const parsed = parseChargeForm(values);
    setErrors(parsed.ok ? {} : parsed.errors);
    if (parsed.ok) void submit(() => action(values));
  }

  const control = (field: keyof ChargeFormValues) => ({
    id: `${id}-${field}`,
    value: values[field],
    "aria-required": true,
    "aria-invalid": errors[field] ? true : undefined,
    "aria-describedby": errors[field] ? `${id}-${field}-error` : undefined,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => update(field, event.target.value),
  });
  const label = (field: keyof ChargeFormValues, text: string) => (
    <label htmlFor={`${id}-${field}`} className={fieldLabel}>
      {text} <span className={shellDangerText}>(obligatorio)</span>
    </label>
  );
  const fieldProblem = (field: keyof ChargeFormValues) => (
    <ErrorText id={`${id}-${field}-error`} text={errors[field] ?? null} />
  );

  return (
    <Sheet
      open={open}
      onOpenChange={changeOpen}
      title={copy.title}
      trigger={
        <button type="button" className={secondaryButton}>
          {copy.trigger}
        </button>
      }
    >
      <p className={sheetText}>{summary}</p>
      <AlertDialog.Description className={sheetText}>{copy.text}</AlertDialog.Description>
      <div className="flex flex-col gap-2">
        {label("classes", "Clases que paga")}
        <input {...control("classes")} inputMode="numeric" autoComplete="off" className={fieldControl} />
        {fieldProblem("classes")}
      </div>
      <div className="flex flex-col gap-2">
        {label("amount", "Valor en COP")}
        <input {...control("amount")} inputMode="numeric" autoComplete="off" className={fieldControl} />
        {fieldProblem("amount")}
      </div>
      <div className="flex flex-col gap-2">
        {label("reason", "Motivo")}
        <textarea {...control("reason")} maxLength={ADMIN_TEXT_MAX} className={`${fieldControl} h-24 py-3`} />
        {fieldProblem("reason")}
      </div>
      <ErrorText text={error} />
      <SheetButtons label={copy.submit} pending={pending} onSubmit={save} />
    </Sheet>
  );
}
