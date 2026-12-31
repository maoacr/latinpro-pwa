"use client";

import { cn } from "cn";
import { useRouter } from "next/navigation";
import { AlertDialog } from "radix-ui";
import { useId, useState } from "react";

import { Field, SelectControl, controlA11y } from "@/components/admin/athletes/form-parts";
import { fieldControl, secondaryButton } from "@/components/admin/athletes/styles";
import { ErrorText, Sheet, sheetText } from "@/components/admin/payments/action-sheet";
import { primaryButton as sheetPrimary, secondaryButton as sheetSecondary } from "@/components/onboarding/styles";
import { longDay } from "@/lib/attendance/dates";
import { timeRange } from "@/lib/groups/blocks";
import {
  type CancelGroupClassValues,
  type ChangeResult,
  type ComingClass,
  GROUP_REASON_HINT,
  HOURS_MESSAGES,
  cancelGroupClassSchema,
} from "@/lib/hours/hours";

import { MakeupChoice, useConfirmedChange } from "./confirmed-change";

/*
 * One class of a group that will not happen: which one, why and whether it is made up for
 * all its athletes (L75). No artboard: the confirmation sheet with the fields of a closure.
 */

export const CANCEL_CLASS = "Cancelar una clase";
export const CLASS_REQUIRED = "Elige la clase.";

type Errors = { when?: string; reason?: string; makeup?: boolean };

export function CancelGroupClass({
  classes,
  action,
}: {
  classes: readonly ComingClass[];
  action: (values: CancelGroupClassValues) => Promise<ChangeResult>;
}) {
  const router = useRouter();
  const id = useId();
  const [open, setOpen] = useState(false);
  /** "YYYY-MM-DD HH:MM" */
  const [when, setWhen] = useState("");
  const [reason, setReason] = useState("");
  const [makeup, setMakeup] = useState<boolean | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const change = useConfirmedChange<CancelGroupClassValues>({
    action: (values) => action(values),
    success: "Clase cancelada",
    onSaved: () => {
      handleOpenChange(false);
      router.refresh();
    },
  });

  function handleOpenChange(next: boolean) {
    if (change.pending) return;
    setOpen(next);
    setWhen("");
    setReason("");
    setMakeup(null);
    setErrors({});
    change.clearError();
  }

  function handleSubmit() {
    const [date = "", startsAt = ""] = when.split(" ");
    const missing: Errors = {
      when: when ? undefined : CLASS_REQUIRED,
      reason: reason.trim() ? undefined : HOURS_MESSAGES.reasonRequired,
      makeup: makeup === null,
    };
    setErrors(missing);
    const parsed = cancelGroupClassSchema.safeParse({ date, startsAt, reason, makeup });
    if (parsed.success) change.submit(parsed.data);
  }

  if (classes.length === 0) return null;
  return (
    <Sheet
      open={open}
      onOpenChange={handleOpenChange}
      title={CANCEL_CLASS}
      trigger={
        <button type="button" className={cn(secondaryButton, "w-full md:w-auto")}>
          {CANCEL_CLASS}
        </button>
      }
    >
      <AlertDialog.Description className={sheetText}>
        A las deportistas del grupo y a su entrenador les llega un aviso, con el motivo.
      </AlertDialog.Description>
      <div className="@container flex flex-col gap-4">
        <Field id={`${id}-when`} label="Clase" required error={errors.when} announceError>
          <SelectControl
            {...controlA11y(`${id}-when`, { error: errors.when, required: true })}
            value={when}
            onChange={(event) => {
              setWhen(event.target.value);
              setErrors((current) => ({ ...current, when: undefined }));
            }}
          >
            <option value="">Elige la clase</option>
            {classes.map((item) => (
              <option key={`${item.date} ${item.startsAt}`} value={`${item.date} ${item.startsAt}`}>
                {`${longDay(item.date)} · ${timeRange(item)}`}
              </option>
            ))}
          </SelectControl>
        </Field>
        <Field id={`${id}-reason`} label="Motivo" required error={errors.reason} hint={GROUP_REASON_HINT} announceError>
          <input
            {...controlA11y(`${id}-reason`, { error: errors.reason, hint: true, required: true })}
            type="text"
            autoComplete="off"
            maxLength={100}
            className={fieldControl}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              setErrors((current) => ({ ...current, reason: undefined }));
            }}
          />
        </Field>
        <MakeupChoice
          of="one"
          value={makeup}
          error={errors.makeup === true}
          onChange={(value) => {
            setMakeup(value);
            setErrors((current) => ({ ...current, makeup: false }));
          }}
        />
      </div>
      <ErrorText text={change.error} />
      <div className="mt-2 flex flex-col gap-3">
        <button
          type="button"
          className={sheetPrimary}
          disabled={change.pending}
          aria-busy={change.pending || undefined}
          onClick={handleSubmit}
        >
          Cancelar clase
        </button>
        <AlertDialog.Cancel className={sheetSecondary} disabled={change.pending}>
          Volver
        </AlertDialog.Cancel>
      </div>
    </Sheet>
  );
}
