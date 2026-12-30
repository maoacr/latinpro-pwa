"use client";

import { cn } from "cn";
import { AlertDialog } from "radix-ui";
import { useState } from "react";

import { note } from "@/components/admin/athletes/styles";
import { Sheet, SheetButtons, sheetText } from "@/components/admin/payments/action-sheet";
import { ATTENDANCE_STATUSES, type AttendanceStatus, type ClassRef } from "@/lib/attendance/classes";
import { longDay } from "@/lib/attendance/dates";
import { newMark } from "@/lib/attendance/marks";

import { STATUS_LABEL } from "./labels";
import { reportSave } from "./save-feedback";
import { choiceItem, choiceTrack, textButton } from "./styles";
import { useAttendanceSync } from "./sync-provider";

/*
 * "Admin · movil|tablet|escritorio · asistencia corregir" (ADR-0013): the attendance of one
 * athlete in one class. The change goes through the same queue as every mark, so it also
 * works without signal, and the audit log keeps who made it.
 */

export const CORRECT_NOTE = "Se registrará quién hizo el cambio y cuándo.";
export const CORRECT_TOAST = {
  saved: "Asistencia corregida",
  queued: "Cambio guardado en este dispositivo",
};

export type CorrectTarget = ClassRef & {
  groupName: string;
  athleteId: string;
  athleteName: string;
  status: AttendanceStatus | null;
};

export function CorrectAttendance({ target, userId }: { target: CorrectTarget; userId: string }) {
  const { save } = useAttendanceSync();
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<AttendanceStatus | null>(target.status);
  const [saving, setSaving] = useState(false);
  const action = target.status === null ? "Marcar" : "Corregir";

  function handleOpenChange(next: boolean) {
    if (saving) return;
    setOpen(next);
    setChoice(target.status);
  }

  async function handleSave() {
    if (saving) return;
    if (choice === null || choice === target.status) return setOpen(false);
    setSaving(true);
    const outcome = await save([newMark(target, { userId, athleteId: target.athleteId, status: choice })]);
    setSaving(false);
    setOpen(false);
    reportSave(outcome, CORRECT_TOAST);
  }

  return (
    <Sheet
      open={open}
      onOpenChange={handleOpenChange}
      title={`${action} asistencia · ${target.athleteName}`}
      trigger={
        <button
          type="button"
          className={textButton}
          aria-label={`${action} asistencia de ${target.athleteName}, ${longDay(target.date).toLowerCase()}`}
        >
          {action}
        </button>
      }
    >
      <AlertDialog.Description className={sheetText}>
        {`${target.groupName} · ${longDay(target.date)} · ${target.startsAt}`}
      </AlertDialog.Description>
      <div role="group" aria-label="Asistencia" className={cn(choiceTrack, "w-full")}>
        {ATTENDANCE_STATUSES.map((status) => (
          <button
            key={status}
            type="button"
            aria-pressed={choice === status}
            disabled={saving}
            className={cn(choiceItem, "h-10 flex-1 text-sm")}
            onClick={() => setChoice(status)}
          >
            {STATUS_LABEL[status]}
          </button>
        ))}
      </div>
      <p className={cn("m-0", note)}>{CORRECT_NOTE}</p>
      <SheetButtons label="Guardar cambio" pending={saving} onSubmit={() => void handleSave()} />
    </Sheet>
  );
}
