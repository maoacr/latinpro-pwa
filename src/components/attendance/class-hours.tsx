"use client";

import { cn } from "cn";
import Link from "@/components/navigation/app-link";

import { listDivider, rowMeta, rowName, sectionCard } from "@/components/admin/athletes/styles";
import { shellFocus } from "@/components/app-shell/shell-styles";
import { badgeTones } from "@/components/payments/styles";
import {
  type AttendanceClass,
  COACH_ATTENDANCE_PATH,
  type ClassHour,
  type ClassRef,
  classHref,
  classScope,
  classState,
} from "@/lib/attendance/classes";
import { markKey } from "@/lib/attendance/marks";
import { athleteCount, timeRange } from "@/lib/groups/blocks";

import { PENDING, RECORDED, TO_SYNC, UNSAVED } from "./labels";

/*
 * The classes of a day of a coach, one card per time (L65), with the rows and the
 * "Pendiente / Registrada" chips of the "Entrenador · … · inicio" artboard. Each row leads
 * to its attendance. Used by "Inicio" and by "Asistencia".
 */

/** Marks by markKey. */
type MarkSet = ReadonlyMap<string, unknown>;

const NO_MARKS: MarkSet = new Map();

function ClassChip({ item, drafts, pending }: { item: AttendanceClass; drafts: MarkSet; pending: MarkSet }) {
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

export function ClassHours({
  hours,
  pending,
  drafts = NO_MARKS,
  onOpen,
}: {
  hours: readonly ClassHour[];
  /** Marks waiting on this device. */
  pending: MarkSet;
  /** Marks not saved yet. */
  drafts?: MarkSet;
  /** Opens a class without leaving the page (it needs no signal); without it, the row navigates. */
  onOpen?: (ref: ClassRef) => void;
}) {
  return hours.map((hour) => (
    <section key={hour.key} aria-label={`Clases de ${timeRange(hour)}`} className={sectionCard}>
      <h2 className="m-0 text-lg leading-[1.3] font-bold">{timeRange(hour)}</h2>
      <ul className="m-0 list-none p-0">
        {hour.classes.map((item) => (
          <li key={item.groupId} className={listDivider}>
            <Link
              href={classHref(COACH_ATTENDANCE_PATH, item)}
              prefetch={false}
              onNavigate={
                onOpen &&
                ((event) => {
                  event.preventDefault();
                  onOpen(item);
                })
              }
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
  ));
}
