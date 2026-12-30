"use client";

import { cn } from "cn";
import Link from "next/link";
import { useState } from "react";

import { listDivider, note, rowMeta, rowName, sectionCard, segmentItem, segmentTrack } from "@/components/admin/athletes/styles";
import { shellFocus } from "@/components/app-shell/shell-styles";
import { badgeTones } from "@/components/payments/styles";
import {
  ADMIN_ATTENDANCE_PATH,
  type AttendanceClass,
  PERIODS,
  type Period,
  classHref,
  classKey,
  classState,
  inPeriod,
  markWindow,
  percent,
  summarize,
} from "@/lib/attendance/classes";
import { dayLabel } from "@/lib/attendance/dates";
import { markKey } from "@/lib/attendance/marks";

import { AttendanceRoll, ClassHeading, type Drafts } from "./attendance-roll";
import { ClassLog } from "./class-log";
import { CorrectAttendance } from "./correct-attendance";
import { PENDING, STATUS_LABEL, TO_SYNC, UNMARKED, classMeta, classTitle } from "./labels";
import { cardTitle, pendingText } from "./styles";
import { useAttendanceSync } from "./sync-provider";
import { SyncStatus } from "./sync-status";
import { type BoardData, useBoard } from "./use-board";

/*
 * "Admin · movil|tablet|escritorio · asistencia" and "asistencia corregir" (brief 6.9,
 * ADR-0013): the classes of today, yesterday or this week with how many came, and inside
 * each one its athletes, "Corregir" and who changed what. A class nobody marked opens as
 * the coach's list, because the admin can also mark it.
 */

export const NO_CLASSES: Record<Period, string> = {
  today: "No hay clases hoy.",
  yesterday: "No hubo clases ayer.",
  week: "No hay clases esta semana.",
};
export const ADMIN_CLASS_NOT_FOUND = "Esa clase no es de los últimos días. Corrígela desde el perfil de la deportista.";

function Progress({ value, label }: { value: number; label: string }) {
  return (
    <span
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
      className="block h-2 overflow-hidden rounded-full bg-primary-foreground/12"
    >
      <span
        className="block h-full rounded-full bg-linear-to-r from-primary to-accent"
        style={{ width: `${value}%` }}
      />
    </span>
  );
}

function ClassRow({ item, today, onOpen }: { item: AttendanceClass; today: string; onOpen: () => void }) {
  const { total, present, marked } = summarize(item.athletes);
  const state = classState(item.athletes);
  const share = percent(present, total) ?? 0;
  const detail =
    state === "empty"
      ? "Sin deportistas"
      : state === "recorded"
        ? `${present} de ${total} asisten`
        : marked > 0
          ? `${marked} de ${total} marcadas`
          : `Registro pendiente de ${item.coachName}`;
  return (
    <li className={listDivider}>
      <Link
        href={classHref(ADMIN_ATTENDANCE_PATH, item)}
        prefetch={false}
        onNavigate={(event) => {
          event.preventDefault();
          onOpen();
        }}
        className={cn("flex flex-col gap-2 rounded-lg py-4 text-foreground no-underline", shellFocus)}
      >
        <span className="flex items-center justify-between gap-4">
          <span className={rowName}>{classTitle(item)}</span>
          {state === "pending" ? (
            <span className={badgeTones.award}>{PENDING}</span>
          ) : state === "recorded" ? (
            <span className="text-sm leading-[normal] font-semibold">{`${share} %`}</span>
          ) : null}
        </span>
        <span className={rowMeta}>{[dayLabel(item.date, today), detail].join(" · ")}</span>
        {state === "recorded" ? <Progress value={share} label={`Asistencia de ${classTitle(item)}`} /> : null}
      </Link>
    </li>
  );
}

function RecordedClass({ item, today, userId, onBack }: { item: AttendanceClass; today: string; userId: string; onBack: () => void }) {
  const { pending } = useAttendanceSync();
  const { total, present, absent } = summarize(item.athletes);
  return (
    <div className="flex flex-col gap-6">
      <ClassHeading item={item} onBack={onBack} />
      <section className={sectionCard} aria-label={`Asistencia de ${classTitle(item)}`}>
        <div className="flex flex-col gap-2">
          <p className={cardTitle}>{classTitle(item)}</p>
          <p className={rowMeta}>{`${classMeta(item, today)} · ${item.coachName}`}</p>
        </div>
        <div className="mt-4 flex flex-wrap gap-4" role="status">
          <span className={badgeTones.info}>{`Asisten ${present} de ${total}`}</span>
          <span className={badgeTones.danger}>{`No asisten ${absent}`}</span>
        </div>
        <ul className="m-0 mt-2 list-none p-0">
          {item.athletes.map((athlete) => (
            <li key={athlete.id} className={cn("flex items-center justify-between gap-4 py-4", listDivider)}>
              <div className="flex min-w-0 flex-col gap-1">
                <span className={cn(rowName, "wrap-break-word")}>{athlete.name}</span>
                {pending.has(markKey({ ...item, athleteId: athlete.id })) ? (
                  <span className={pendingText}>{TO_SYNC}</span>
                ) : athlete.markedBy ? (
                  <span className={rowMeta}>{`Marcó ${athlete.markedBy}`}</span>
                ) : null}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-2">
                <span
                  className={
                    athlete.status === null
                      ? badgeTones.neutral
                      : badgeTones[athlete.status === "present" ? "info" : "danger"]
                  }
                >
                  {athlete.status ? STATUS_LABEL[athlete.status] : UNMARKED}
                </span>
                <CorrectAttendance
                  userId={userId}
                  target={{ ...item, athleteId: athlete.id, athleteName: athlete.name, status: athlete.status }}
                />
              </div>
            </li>
          ))}
        </ul>
      </section>
      <ClassLog item={item} version={item.athletes.map(({ markedAt }) => markedAt).join()} />
    </div>
  );
}

export function AdminAttendance(data: BoardData) {
  const { today, classes, open, isMissing, openClass, closeClass } = useBoard(data, ADMIN_ATTENDANCE_PATH);
  const [period, setPeriod] = useState<Period>("today");
  const [drafts, setDrafts] = useState<Drafts>(new Map());

  if (open) {
    const isStarted = summarize(open.athletes).marked > 0;
    return (
      <div className="flex flex-col gap-6">
        <SyncStatus classes={classes} />
        {isStarted ? (
          <RecordedClass item={open} today={today} userId={data.userId} onBack={closeClass} />
        ) : (
          <AttendanceRoll
            key={classKey(open)}
            item={open}
            today={today}
            window={markWindow(open.date, today, null)}
            reader="admin"
            userId={data.userId}
            drafts={drafts}
            onDraftsChange={setDrafts}
            onBack={closeClass}
          />
        )}
      </div>
    );
  }

  const shown = classes
    .filter((item) => inPeriod(item.date, period, today))
    // Newest day first; within a day, in the order of the timetable.
    .toSorted((a, b) => b.date.localeCompare(a.date));
  const totals = summarize(shown.flatMap((item) => item.athletes));

  return (
    <div className="flex flex-col gap-6">
      <SyncStatus classes={classes} />
      {isMissing ? <p className={cn("m-0", note)}>{ADMIN_CLASS_NOT_FOUND}</p> : null}
      <div role="group" aria-label="Periodo" className={segmentTrack}>
        {PERIODS.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={value === period}
            className={cn(segmentItem(value === period), "cursor-pointer border-0", value !== period && "bg-transparent")}
            onClick={() => setPeriod(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-4" role="status">
        <span className={badgeTones.info}>{`Asisten ${totals.present}`}</span>
        <span className={badgeTones.danger}>{`No asisten ${totals.absent}`}</span>
      </div>
      <section className={sectionCard} aria-label="Clases">
        {shown.length ? (
          <ul className="m-0 list-none p-0">
            {shown.map((item) => (
              <ClassRow key={classKey(item)} item={item} today={today} onOpen={() => openClass(item)} />
            ))}
          </ul>
        ) : (
          <p className={cn(rowMeta, "py-4 text-center")}>{NO_CLASSES[period]}</p>
        )}
      </section>
    </div>
  );
}
