"use client";

import { cn } from "cn";
import { useEffect, useRef, useState } from "react";

import { listDivider, note, pageSubtitle, pageTitle, rowMeta, rowName, sectionCard } from "@/components/admin/athletes/styles";
import { useLeaveGuard } from "@/components/leave-guard";
import { badgeTones } from "@/components/payments/styles";
import {
  ATTENDANCE_STATUSES,
  type AttendanceClass,
  type AttendanceStatus,
  type MarkWindow,
  summarize,
} from "@/lib/attendance/classes";
import { markKey, newMark } from "@/lib/attendance/marks";

import { CHOICE_LABEL, TO_SYNC, UNSAVED, classMeta, classTitle, leaveText } from "./labels";
import { reportSave } from "./save-feedback";
import { cardTitle, choiceItem, choiceTrack, pendingText, textButton, wideButton } from "./styles";
import { useAttendanceSync } from "./sync-provider";

/*
 * A class of "Entrenador · movil|tablet|escritorio · asistencia" (brief 5.2): "Asiste / No
 * asiste" for each athlete, "Marcar todas presentes" and "Guardar asistencia". The admin
 * uses the same one for a class nobody marked yet (ADR-0013).
 */

export const EMPTY_GROUP_TITLE = "Este grupo no tiene deportistas";
export const EMPTY_GROUP_TEXT: Record<"coach" | "admin", string> = {
  coach: "Pídele a la administración que asigne deportistas a este grupo.",
  admin: "Asigna el grupo a cada deportista desde su perfil, en Plan y nivel.",
};
export const NOT_MARKABLE: Record<Exclude<MarkWindow, "open">, string> = {
  future: "Podrás marcar la asistencia el día de la clase.",
  closed: "Ya pasó el plazo para marcar esta clase. La administración puede corregirla.",
};
export const SAVE_TOAST = {
  saved: "Asistencia guardada",
  queued: "Asistencia guardada en este dispositivo",
};

/** Marks not saved yet, by markKey. The screen keeps them, so going back does not lose them. */
export type Drafts = ReadonlyMap<string, AttendanceStatus>;

function Choice({
  name,
  value,
  disabled,
  onChange,
}: {
  name: string;
  value: AttendanceStatus | null;
  disabled: boolean;
  onChange: (status: AttendanceStatus) => void;
}) {
  return (
    <div role="group" aria-label={`Asistencia de ${name}`} className={choiceTrack}>
      {ATTENDANCE_STATUSES.map((status) => (
        <button
          key={status}
          type="button"
          aria-pressed={value === status}
          disabled={disabled}
          className={cn(choiceItem, "disabled:cursor-default")}
          onClick={() => onChange(status)}
        >
          {CHOICE_LABEL[status]}
        </button>
      ))}
    </div>
  );
}

export function EmptyGroup({ reader }: { reader: "coach" | "admin" }) {
  return (
    <section className={sectionCard} aria-labelledby="grupo-vacio">
      <div className="p-6 text-center">
        <h2 id="grupo-vacio" className={cn(pageTitle, "md:text-[1.75rem]")}>
          {EMPTY_GROUP_TITLE}
        </h2>
        <p className={pageSubtitle}>{EMPTY_GROUP_TEXT[reader]}</p>
      </div>
    </section>
  );
}

/** "Volver a las clases" and the name of the open class, which takes the focus. */
export function ClassHeading({ item, onBack }: { item: AttendanceClass; onBack: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="flex flex-col items-start gap-4">
      <button type="button" className={textButton} onClick={onBack}>
        <span aria-hidden="true">← </span>Volver a las clases
      </button>
      <h2 ref={heading} tabIndex={-1} className={cn(pageSubtitle, "mt-0 outline-none")}>
        {classTitle(item)}
      </h2>
    </div>
  );
}

export function AttendanceRoll({
  item,
  today,
  window,
  reader,
  userId,
  drafts,
  onDraftsChange,
  onBack,
}: {
  item: AttendanceClass;
  today: string;
  window: MarkWindow;
  reader: "coach" | "admin";
  userId: string;
  drafts: Drafts;
  onDraftsChange: (drafts: Drafts) => void;
  onBack: () => void;
}) {
  const { pending, save } = useAttendanceSync();
  const [saving, setSaving] = useState(false);
  const canMark = window === "open";
  const keyOf = (athleteId: string) => markKey({ ...item, athleteId });

  const rows = item.athletes.map((athlete) => {
    const key = keyOf(athlete.id);
    const draft = drafts.get(key);
    return { ...athlete, key, saved: athlete.status, status: draft ?? athlete.status, isDraft: draft !== undefined };
  });
  const changed = rows.filter((row) => row.isDraft);
  const { total, present, absent, marked } = summarize(rows);
  const guard = useLeaveGuard({
    isDirty: changed.length > 0,
    text: leaveText(changed.length),
    onDiscard: () => onDraftsChange(withoutKeys(drafts, changed.map((row) => row.key))),
  });

  /** A mark equal to the saved one is not a change. */
  function choose(choices: ReadonlyArray<{ key: string; saved: AttendanceStatus | null; status: AttendanceStatus }>) {
    const next = new Map(drafts);
    for (const { key, saved, status } of choices) {
      if (saved === status) next.delete(key);
      else next.set(key, status);
    }
    onDraftsChange(next);
  }

  async function handleSave() {
    if (saving || changed.length === 0) return;
    setSaving(true);
    try {
      const marks = changed.map((row) => newMark(item, { userId, athleteId: row.id, status: row.status! }));
      const outcome = await save(marks);
      onDraftsChange(withoutKeys(drafts, changed.map((row) => row.key)));
      reportSave(outcome, SAVE_TOAST);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <ClassHeading item={item} onBack={() => guard.request(onBack)} />
      {rows.length === 0 ? (
        <EmptyGroup reader={reader} />
      ) : (
        <>
          {canMark ? null : <p className={cn("m-0", note)}>{NOT_MARKABLE[window]}</p>}
          <section className={sectionCard} aria-label={`Asistencia de ${classTitle(item)}`}>
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <p className={cardTitle}>{classTitle(item)}</p>
                <p className={rowMeta}>{classMeta(item, today)}</p>
              </div>
              <div className="flex flex-wrap items-center gap-4" role="status">
                <span className={badgeTones.info}>{`Asisten ${present} de ${total}`}</span>
                <span className={badgeTones.danger}>{`No asisten ${absent}`}</span>
                {marked < total ? <span className={badgeTones.neutral}>{`Sin marcar ${total - marked}`}</span> : null}
              </div>
              {canMark ? (
                <button
                  type="button"
                  className={cn(textButton, "self-start")}
                  disabled={saving}
                  onClick={() => choose(rows.map((row) => ({ ...row, status: "present" })))}
                >
                  Marcar todas presentes
                </button>
              ) : null}
            </div>
            <ul className="m-0 mt-2 list-none p-0">
              {rows.map((row) => (
                <li key={row.id} className={cn("flex items-center justify-between gap-4 py-4", listDivider)}>
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className={cn(rowName, "wrap-break-word")}>{row.name}</span>
                    {row.isDraft ? (
                      <span className={pendingText}>{UNSAVED}</span>
                    ) : pending.has(row.key) ? (
                      <span className={pendingText}>{TO_SYNC}</span>
                    ) : row.markedBy ? (
                      <span className={rowMeta}>{`Marcó ${row.markedBy}`}</span>
                    ) : null}
                  </div>
                  <Choice
                    name={row.name}
                    value={row.status}
                    disabled={!canMark || saving}
                    onChange={(status) => choose([{ ...row, status }])}
                  />
                </li>
              ))}
            </ul>
          </section>
          {canMark ? (
            <button
              type="button"
              className={wideButton}
              disabled={saving || changed.length === 0}
              aria-busy={saving || undefined}
              onClick={handleSave}
            >
              {saving ? "Guardando…" : "Guardar asistencia"}
            </button>
          ) : null}
        </>
      )}
      {guard.dialog}
    </div>
  );
}

function withoutKeys(drafts: Drafts, keys: readonly string[]): Drafts {
  const next = new Map(drafts);
  for (const key of keys) next.delete(key);
  return next;
}
