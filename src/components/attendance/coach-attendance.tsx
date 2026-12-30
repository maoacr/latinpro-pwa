"use client";

import { cn } from "cn";
import Link from "next/link";
import { useState } from "react";

import { listDivider, note, rowMeta, rowName, sectionCard, segmentItem, segmentTrack } from "@/components/admin/athletes/styles";
import { shellFocus } from "@/components/app-shell/shell-styles";
import { badgeTones } from "@/components/payments/styles";
import { EMPTY_DAY } from "@/components/schedule/day-blocks";
import { EmptyClasses } from "@/components/schedule/empty-classes";
import {
  type AttendanceClass,
  COACH_ATTENDANCE_PATH,
  classHref,
  classKey,
  classScope,
  classState,
  coachDates,
  hoursOn,
  markWindow,
} from "@/lib/attendance/classes";
import { dayLabel, longDay } from "@/lib/attendance/dates";
import { markKey } from "@/lib/attendance/marks";
import { athleteCount, timeRange } from "@/lib/groups/blocks";

import { AttendanceRoll, type Drafts } from "./attendance-roll";
import { PENDING, RECORDED, TO_SYNC, UNSAVED } from "./labels";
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

type MarkSet = ReadonlyMap<string, unknown>;

function ClassChip({ item, drafts, pending }: { item: AttendanceClass; drafts: Drafts; pending: MarkSet }) {
  const has = (marks: MarkSet) => item.athletes.some(({ id }) => marks.has(markKey({ ...item, athleteId: id })));
  if (has(drafts)) return <span className={badgeTones.award}>{UNSAVED}</span>;
  if (has(pending)) return <span className={badgeTones.award}>{TO_SYNC}</span>;
  const state = classState(item.athletes);
  if (state === "empty") return null;
  return state === "recorded" ? (
    <span className={badgeTones.info}>{RECORDED}</span>
  ) : (
    <span className={badgeTones.award}>{PENDING}</span>
  );
}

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
      <div className="flex flex-col gap-6">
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
    <div className="flex flex-col gap-6">
      <SyncStatus classes={classes} />
      {isMissing ? <p className={cn("m-0", note)}>{CLASS_NOT_FOUND}</p> : null}
      {classes.length === 0 ? (
        <EmptyClasses />
      ) : (
        <>
          <DayPicker dates={dates} today={today} value={date} onChange={setPicked} />
          <section aria-label={`Clases del ${longDay(date).toLowerCase()}`} className="flex flex-col gap-4">
            {hours.length === 0 ? (
              <div className={sectionCard}>
                <p className={cn(rowMeta, "py-4 text-center")}>{EMPTY_DAY}</p>
              </div>
            ) : null}
            {hours.map((hour) => (
              <section key={hour.key} aria-label={`Clases de ${timeRange(hour)}`} className={sectionCard}>
                <h2 className="m-0 text-lg leading-[1.3] font-bold">{timeRange(hour)}</h2>
                <ul className="m-0 list-none p-0">
                  {hour.classes.map((item) => (
                    <li key={item.groupId} className={listDivider}>
                      <Link
                        href={classHref(COACH_ATTENDANCE_PATH, item)}
                        prefetch={false}
                        onNavigate={(event) => {
                          event.preventDefault();
                          openClass(item);
                        }}
                        className={cn(
                          "flex items-center justify-between gap-4 rounded-lg py-4 text-foreground no-underline",
                          shellFocus,
                        )}
                      >
                        <span className="flex min-w-0 flex-col gap-1">
                          <span className={rowName}>{item.groupName}</span>
                          <span className={rowMeta}>
                            {[classScope(item), athleteCount(item.athletes.length)].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                        <ClassChip item={item} drafts={drafts} pending={pending} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
