"use client";

import { cn } from "cn";
import { AlertDialog } from "radix-ui";
import { useId, useState } from "react";

import { Field, controlA11y } from "@/components/admin/athletes/form-parts";
import { secondaryButton } from "@/components/admin/athletes/styles";
import { ErrorText, Sheet, sheetText } from "@/components/admin/payments/action-sheet";
import { textAreaControl } from "@/components/forms/styles";
import { primaryButton as sheetPrimary, secondaryButton as sheetSecondary } from "@/components/onboarding/styles";
import { CANCEL_REASON_MAX, type CancelAction, type PersonalizedClass } from "@/lib/personalized/classes";
import { cancelReasonSchema } from "@/lib/personalized/schema";
import { monthName } from "@/lib/plans/plan-choice";

import { useClassChange } from "./use-class-change";

/*
 * "Admin · … · cancelar": the class goes and whoever bought it gets it back. The athlete
 * uses it within its month; when the academy cancels, also the next one (ADR-0038). The admin
 * writes why, because the athlete reads it.
 */

export const CANCEL_TITLE = "¿Cancelar esta clase personalizada?";

function returnText(item: PersonalizedClass, byAdmin: boolean): string {
  return byAdmin
    ? `${item.athleteName} recupera su clase y la puede agendar de nuevo este mes o el siguiente.`
    : `Recuperas tu clase para agendarla en otra fecha de ${monthName(item.date)}.`;
}

export function CancelClass({
  item,
  byAdmin,
  noticeHours,
  action,
}: {
  item: PersonalizedClass;
  byAdmin: boolean;
  noticeHours: number;
  action: CancelAction;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string>();
  const { pending, error, setError, send } = useClassChange({
    success: "Clase cancelada",
    noticeHours,
    onSaved: () => setOpen(false),
  });

  function handleOpenChange(next: boolean) {
    if (pending) return;
    setOpen(next);
    setError(null);
    setReasonError(undefined);
  }

  function handleCancel() {
    if (byAdmin) {
      const parsed = cancelReasonSchema.safeParse(reason);
      if (!parsed.success) return setReasonError(parsed.error.issues[0].message);
    }
    void send(() => action(reason));
  }

  return (
    <Sheet
      open={open}
      onOpenChange={handleOpenChange}
      title={CANCEL_TITLE}
      trigger={
        <button type="button" className={cn(secondaryButton, "w-full md:w-auto")}>
          Cancelar clase
        </button>
      }
    >
      <AlertDialog.Description className={sheetText}>{returnText(item, byAdmin)}</AlertDialog.Description>
      {byAdmin ? (
        <Field id={`${id}-reason`} label="Motivo" required hint="La deportista lo lee." error={reasonError} announceError>
          <textarea
            {...controlA11y(`${id}-reason`, { error: reasonError, hint: true, required: true })}
            className={textAreaControl}
            maxLength={CANCEL_REASON_MAX}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              setReasonError(undefined);
            }}
          />
        </Field>
      ) : null}
      <ErrorText text={error} />
      <div className="mt-2 flex flex-col gap-3">
        <button type="button" className={sheetPrimary} disabled={pending} aria-busy={pending || undefined} onClick={handleCancel}>
          Cancelar clase
        </button>
        <AlertDialog.Cancel className={sheetSecondary} disabled={pending}>
          Volver
        </AlertDialog.Cancel>
      </div>
    </Sheet>
  );
}
