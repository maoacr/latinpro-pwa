"use client";

import { cn } from "cn";
import { useRouter } from "next/navigation";
import { AlertDialog } from "radix-ui";
import { useId, useState } from "react";
import { toast } from "sonner";

import { shellDangerText, shellFocus, shellGlass, shellSoftText } from "@/components/app-shell/shell-styles";
import { fieldControl, fieldError, fieldLabel, linkButton, primaryButton, secondaryButton } from "@/components/onboarding/styles";
import { reasonBox } from "@/components/payments/styles";
import {
  ADMIN_TEXT_MAX,
  MANUAL_WARNING,
  QUICK_REASONS,
  type QuickReason,
  manualNoteError,
  rejectReasonError,
} from "@/lib/payments/admin";
import type { AdminPaymentResult } from "@/lib/payments/admin-data";
import type { PaymentStatus } from "@/lib/payments/status";

/*
 * Actions of "Admin · movil|tablet|escritorio · pagos comprobante" (S4; ADR-0012,
 * ADR-0037, L61): "Confirmar pago" (confirmation sheet of "pagos confirmar"), "Rechazar"
 * (quick reasons and mandatory reason of "pagos rechazar") and "Registrar pago manual"
 * (warning and mandatory note, L61). A pending payment only allows the manual payment.
 */

export const PAYMENT_ACTION_INPUT = `Revisa el motivo: puede tener hasta ${ADMIN_TEXT_MAX} caracteres.`;
export const PAYMENT_ACTION_STALE = "Este pago ya cambió de estado. Vuelve a la bandeja.";
export const PAYMENT_ACTION_FORBIDDEN = "No tienes permiso para cambiar este pago.";
export const PAYMENT_ACTION_ERROR = "No pudimos guardar el cambio. Inténtalo de nuevo.";

const SUCCESS = {
  confirm: "Pago confirmado",
  reject: "Comprobante rechazado",
  manual: "Pago manual registrado",
} as const;

export type ReviewActionsProps = {
  status: PaymentStatus;
  athleteName: string;
  /** "enero" */
  month: string;
  /** "$180.000" */
  amount: string;
  returnHref: string;
  confirmAction: () => Promise<AdminPaymentResult>;
  rejectAction: (values: { quick: QuickReason | null; text: string }) => Promise<AdminPaymentResult>;
  manualAction: (note: string) => Promise<AdminPaymentResult>;
};

function errorFor(result: AdminPaymentResult): string {
  if (result.status === "invalid_input") return PAYMENT_ACTION_INPUT;
  if (result.status === "invalid" || result.status === "not_found") return PAYMENT_ACTION_STALE;
  if (result.status === "forbidden") return PAYMENT_ACTION_FORBIDDEN;
  return PAYMENT_ACTION_ERROR;
}

const sheet = cn(
  "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2.5rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-[1.75rem] bg-card/90 p-7 text-foreground md:w-120",
  shellGlass,
);
const sheetTitle = "m-0 text-xl leading-[1.25] font-bold";
const sheetText = cn("m-0 text-[0.9375rem] leading-[1.55]", shellSoftText);

type Kind = keyof typeof SUCCESS;

function useSubmit(kind: Kind, returnHref: string, onSaved: () => void) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(call: () => Promise<AdminPaymentResult>) {
    if (pending) return;
    setPending(true);
    setError(null);
    let result: AdminPaymentResult;
    try {
      result = await call();
    } catch {
      result = { status: "error" };
    }
    setPending(false);
    if (result.status === "saved") {
      // Close and clear: in the athlete profile the same button stays for the next open month.
      onSaved();
      toast.success(SUCCESS[kind]);
      router.push(returnHref);
      router.refresh();
      return;
    }
    setError(errorFor(result));
  }
  return { pending, error, setError, submit };
}

function Sheet({
  trigger,
  title,
  open,
  onOpenChange,
  children,
}: {
  trigger: React.ReactNode;
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Trigger asChild>{trigger}</AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-background/60" />
        <AlertDialog.Content className={sheet}>
          <AlertDialog.Title className={sheetTitle}>{title}</AlertDialog.Title>
          {children}
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

function SheetButtons({ label, pending, onSubmit }: { label: string; pending: boolean; onSubmit: () => void }) {
  return (
    <div className="mt-2 flex flex-col gap-3">
      <button type="button" className={primaryButton} disabled={pending} aria-busy={pending || undefined} onClick={onSubmit}>
        {label}
      </button>
      <AlertDialog.Cancel className={secondaryButton} disabled={pending}>
        Cancelar
      </AlertDialog.Cancel>
    </div>
  );
}

function ErrorText({ id, text }: { id?: string; text: string | null }) {
  if (!text) return null;
  return (
    <p id={id} role="alert" className={fieldError}>
      {text}
    </p>
  );
}

function ConfirmPayment(props: ReviewActionsProps) {
  const [open, setOpen] = useState(false);
  const { pending, error, setError, submit } = useSubmit("confirm", props.returnHref, () => setOpen(false));
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        setOpen(next);
        if (!next) setError(null);
      }}
      title={`¿Confirmar el pago de ${props.athleteName}?`}
      trigger={
        <button type="button" className={primaryButton}>
          Confirmar pago
        </button>
      }
    >
      <AlertDialog.Description className={sheetText}>
        {`Monto esperado ${props.amount} · ${props.month}. La deportista verá el pago como Confirmado.`}
      </AlertDialog.Description>
      <ErrorText text={error} />
      <SheetButtons label="Confirmar pago" pending={pending} onSubmit={() => submit(props.confirmAction)} />
    </Sheet>
  );
}

function RejectPayment(props: ReviewActionsProps) {
  const ids = { text: useId(), error: useId() };
  const [open, setOpen] = useState(false);
  const [quick, setQuick] = useState<QuickReason | null>(null);
  const [text, setText] = useState("");
  const [fieldProblem, setFieldProblem] = useState<string | null>(null);
  const { pending, error, setError, submit } = useSubmit("reject", props.returnHref, () => {
    setOpen(false);
    reset();
  });
  function reset() {
    setQuick(null);
    setText("");
    setFieldProblem(null);
    setError(null);
  }
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        setOpen(next);
        if (!next) reset();
      }}
      title={`Rechazar comprobante de ${props.athleteName}`}
      trigger={
        <button type="button" className={secondaryButton}>
          Rechazar
        </button>
      }
    >
      <AlertDialog.Description className={sheetText}>
        La deportista verá el motivo y podrá subir un nuevo comprobante.
      </AlertDialog.Description>
      <div role="radiogroup" aria-label="Motivo rápido" className="flex flex-wrap gap-2 rounded-[1.25rem] bg-primary-foreground/6 p-1">
        {QUICK_REASONS.map((reason) => (
          <button
            key={reason}
            type="button"
            role="radio"
            aria-checked={quick === reason}
            onClick={() => setQuick(quick === reason ? null : reason)}
            className={cn(
              "min-h-11 flex-1 cursor-pointer rounded-full border-0 bg-transparent px-3 text-sm leading-[1.2] font-semibold text-muted-foreground aria-checked:bg-primary/40 aria-checked:text-foreground",
              shellFocus,
            )}
          >
            {reason}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor={ids.text} className={fieldLabel}>
          Motivo del rechazo <span className={shellDangerText}>(obligatorio)</span>
        </label>
        <textarea
          id={ids.text}
          value={text}
          maxLength={ADMIN_TEXT_MAX}
          placeholder="Escribe el motivo"
          aria-invalid={fieldProblem ? true : undefined}
          aria-describedby={fieldProblem ? ids.error : undefined}
          onChange={(event) => setText(event.target.value)}
          className={cn(fieldControl, "h-24 py-3")}
        />
        <ErrorText id={ids.error} text={fieldProblem} />
      </div>
      <ErrorText text={error} />
      <SheetButtons
        label="Rechazar pago"
        pending={pending}
        onSubmit={() => {
          const problem = rejectReasonError(text);
          setFieldProblem(problem);
          if (!problem) void submit(() => props.rejectAction({ quick, text: text.trim() }));
        }}
      />
    </Sheet>
  );
}

export type ManualPaymentButtonProps = {
  returnHref: string;
  manualAction: (note: string) => Promise<AdminPaymentResult>;
  /** "Pago de febrero · $180.000", shown above the warning when set. */
  summary?: string;
  /** Full-width secondary button (athlete profile) instead of the viewer's link. */
  block?: boolean;
};

/** "Registrar pago manual" with the L61 warning and the mandatory note (viewer and profile). */
export function ManualPaymentButton(props: ManualPaymentButtonProps) {
  const ids = { text: useId(), error: useId() };
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [fieldProblem, setFieldProblem] = useState<string | null>(null);
  const { pending, error, setError, submit } = useSubmit("manual", props.returnHref, () => {
    setOpen(false);
    setNote("");
    setFieldProblem(null);
  });
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        setOpen(next);
        if (!next) {
          setNote("");
          setFieldProblem(null);
          setError(null);
        }
      }}
      title="Registrar pago manual"
      trigger={
        <button type="button" className={props.block ? secondaryButton : cn(linkButton, "min-h-11 self-center")}>
          Registrar pago manual
        </button>
      }
    >
      {props.summary && <p className={sheetText}>{props.summary}</p>}
      <AlertDialog.Description className={reasonBox}>{MANUAL_WARNING}</AlertDialog.Description>
      <div className="flex flex-col gap-2">
        <label htmlFor={ids.text} className={fieldLabel}>
          Motivo del pago manual <span className={shellDangerText}>(obligatorio)</span>
        </label>
        <textarea
          id={ids.text}
          value={note}
          maxLength={ADMIN_TEXT_MAX}
          aria-invalid={fieldProblem ? true : undefined}
          aria-describedby={fieldProblem ? ids.error : undefined}
          onChange={(event) => setNote(event.target.value)}
          className={cn(fieldControl, "h-24 py-3")}
        />
        <ErrorText id={ids.error} text={fieldProblem} />
      </div>
      <ErrorText text={error} />
      <SheetButtons
        label="Registrar pago manual"
        pending={pending}
        onSubmit={() => {
          const problem = manualNoteError(note);
          setFieldProblem(problem);
          if (!problem) void submit(() => props.manualAction(note.trim()));
        }}
      />
    </Sheet>
  );
}

export function ReviewActions(props: ReviewActionsProps) {
  if (props.status === "confirmed") return null;
  return (
    <div className="flex flex-col gap-4 md:flex-row md:flex-wrap md:items-center">
      {props.status === "to_confirm" && (
        <>
          <ConfirmPayment {...props} />
          <RejectPayment {...props} />
        </>
      )}
      <ManualPaymentButton returnHref={props.returnHref} manualAction={props.manualAction} />
    </div>
  );
}
