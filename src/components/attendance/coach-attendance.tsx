"use client";

import { cn } from "cn";
import { useState } from "react";

import { note, rowMeta, sectionCard, segmentItem, segmentTrack } from "@/components/admin/athletes/styles";
import { EMPTY_DAY } from "@/components/schedule/agenda-day";
import { EmptyClasses } from "@/components/schedule/empty-classes";
import {
  COACH_ATTENDANCE_PATH,
  classKey,
  coachDates,
  hoursOn,
  markWindow,
} from "@/lib/attendance/classes";
import { dayLabel, longDay } from "@/lib/attendance/dates";

import { AttendanceRoll, type Drafts } from "./attendance-roll";
import { ClassHours } from "./class-hours";
import { SyncStatus } from "./sync-status";
import { useAttendanceSync } from "./sync-provider";
import { type BoardData, useBoard } from "./use-board";

/*
 * "Entrenador · movil|tablet|escritorio · asistencia" (brief 5.2, ADR-0013, ADR-0027): the
 * classes of today, or of a past day she can still mark, with the rows and the "Pendiente /
 * Registrada" chips of her "Inicio" artboard, one card per time (L65); a class opens to be
 * marked. Everything works on data already in the page, so it also works without signal.
 */

export const CLASS_NOT_FOUND = "Esa clase no está entre las que puedes marcar.";

function DayPicker({
  dates,
  today,
  value,
  onChange,
}: {
  dates: readonly string[];
  today: string;
  value: string;
  onChange: (date: string) => void;
}) {
  return (
    <div role="group" aria-label="Día" className={segmentTrack}>
      {dates.map((date) => (
        <button
          key={date}
          type="button"
          aria-label={longDay(date)}
          aria-pressed={date === value}
          className={cn(segmentItem(date === value), "cursor-pointer border-0", date !== value && "bg-transparent")}
          onClick={() => onChange(date)}
        >
          {dayLabel(date, today)}
        </button>
      ))}
    </div>
  );
}

export function CoachAttendance({ coachDays, ...data }: BoardData & { coachDays: number }) {
  const { today, classes, open, isMissing, openClass, closeClass } = useBoard(data, COACH_ATTENDANCE_PATH);
  const { pending } = useAttendanceSync();
  const [picked, setPicked] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Drafts>(new Map());

  if (open) {
    return (
      <div className="flex flex-col gap-section">
        <SyncStatus classes={classes} />
        <AttendanceRoll
          key={classKey(open)}
          item={open}
          today={today}
          window={markWindow(open.date, today, coachDays)}
          reader="coach"
          userId={data.userId}
          drafts={drafts}
          onDraftsChange={setDrafts}
          onBack={() => {
            setPicked(open.date);
            closeClass();
          }}
        />
      </div>
    );
  }

  const dates = coachDates(classes, today, coachDays);
  const date = picked && dates.includes(picked) ? picked : today;
  const hours = hoursOn(classes, date);

  return (
    <div className="flex flex-col gap-section">
      <SyncStatus classes={classes} />
      {isMissing ? <p className={cn("m-0", note)}>{CLASS_NOT_FOUND}</p> : null}
      {classes.length === 0 ? (
        <EmptyClasses />
      ) : (
        <>
          <DayPicker dates={dates} today={today} value={date} onChange={setPicked} />
          <section aria-label={`Clases del ${longDay(date).toLowerCase()}`} className="flex flex-col gap-stack">
            {hours.length === 0 ? (
              <div className={sectionCard}>
                <p className={cn(rowMeta, "py-row text-center")}>{EMPTY_DAY}</p>
              </div>
            ) : null}
            <ClassHours hours={hours} drafts={drafts} pending={pending} onOpen={openClass} />
          </section>
        </>
      )}
    </div>
  );
}
