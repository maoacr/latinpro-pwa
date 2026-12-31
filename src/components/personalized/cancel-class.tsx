"use client";

import { cn } from "cn";
import { AlertDialog } from "radix-ui";
import { useId, useState } from "react";

import { secondaryButton } from "@/components/admin/athletes/styles";
import { ReasonField } from "@/components/admin/hours/reason-field";
import { ErrorText, Sheet, sheetText } from "@/components/admin/payments/action-sheet";
import { primaryButton as sheetPrimary, secondaryButton as sheetSecondary } from "@/components/onboarding/styles";
import { CANCEL_REASON_MAX, type CancelAction, type PersonalizedClass } from "@/lib/personalized/classes";
import { cancelReasonSchema } from "@/lib/personalized/schema";
import { monthName } from "@/lib/plans/plan-choice";

import { useClassChange } from "./use-class-change";

/*
 * "Admin · … · cancelar": the class goes and whoever bought it gets it back. The athlete
 * uses it within its month; when the academy cancels, also the next one (ADR-0038). The admin
 * says why, because the athlete reads it.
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
    setReason("");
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
        <div className="@container flex flex-col gap-4">
          <ReasonField
            id={`${id}-reason`}
            required
            hint="La deportista lo lee."
            error={reasonError}
            maxLength={CANCEL_REASON_MAX}
            onChange={(value) => {
              setReason(value);
              setReasonError(undefined);
            }}
          />
        </div>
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
