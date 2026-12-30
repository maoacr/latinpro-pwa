import { cn } from "cn";
import Link from "next/link";

import { adminFocus, pageSubtitle } from "@/components/admin/athletes/styles";
import { COACH_ATTENDANCE_PATH, classHref } from "@/lib/attendance/classes";
import { addDays, mondayOf } from "@/lib/attendance/dates";
import { ClassSection } from "@/components/personalized/class-list";
import { blocksOn } from "@/lib/groups/blocks";
import type { ScheduleGroup } from "@/lib/groups/groups";
import { AGENDA_PATH } from "@/lib/groups/schema";
import type { Weekday } from "@/lib/groups/week";
import { type GroupClassChange, comingChanges } from "@/lib/hours/hours";
import type { PersonalizedClass } from "@/lib/personalized/classes";
import { coachClassPath } from "@/lib/personalized/paths";

import { ClassChanges } from "./class-changes";
import { DayBlocks } from "./day-blocks";
import { DayFilter } from "./day-filter";
import { EmptyClasses } from "./empty-classes";
import { WeekCalendar } from "./week-calendar";

/*
 * "Entrenador · movil|tablet|escritorio · agenda" (brief §5.2): her week of classes,
 * each class of this week leading to its attendance. The levels she leads at the same time come in one card (L65). No "Libre"
 * rows, no rooms and no clash note (ADR-0036, L65). The page title comes from the shell.
 * What changed goes first; the personalized classes of the day go under its groups and the
 * following ones last, because athletes book beyond this week (ADR-0038).
 */

export const AGENDA_SUBTITLE = "Tu semana de clases.";

/** "Pasar asistencia" of the "inicio" artboard, on the classes of this week up to today. */
function AttendanceLink({ group, date, startsAt }: { group: ScheduleGroup; date: string; startsAt: string }) {
  return (
    <Link
      href={classHref(COACH_ATTENDANCE_PATH, { groupId: group.id, date, startsAt })}
      aria-label={`Pasar asistencia de ${group.name}`}
      className={cn(
        "shrink-0 rounded-lg text-[0.9375rem] leading-[normal] font-semibold text-accent no-underline",
        adminFocus,
      )}
    >
      Pasar asistencia
    </Link>
  );
}

export function CoachAgenda({
  groups,
  personalized,
  changes,
  day,
  today,
}: {
  groups: ScheduleGroup[];
  /** From Monday of this week on, cancelled ones included. */
  personalized: readonly PersonalizedClass[];
  changes: readonly GroupClassChange[];
  day: Weekday;
  /** "YYYY-MM-DD" in Bogotá. */
  today: string;
}) {
  const booked = personalized.filter(({ status }) => status === "scheduled");
  const coming = comingChanges(changes, today);
  if (groups.length + booked.length + coming.length === 0) return <EmptyClasses />;
  const date = addDays(mondayOf(today), day - 1);
  const blocks = blocksOn(groups, day);
  const bookedToday = booked.filter((item) => item.date === date);
  const rows = { reader: "coach", today, hrefFor: coachClassPath } as const;

  return (
    <div className="flex flex-col gap-6">
      <p className={cn(pageSubtitle, "mt-0")}>{AGENDA_SUBTITLE}</p>
      <ClassChanges changes={coming} today={today} />
      <DayFilter path={AGENDA_PATH} day={day} />
      {blocks.length || !bookedToday.length ? (
        <DayBlocks
          day={day}
          blocks={blocks}
          showCoaches={false}
          action={
            date <= today
              ? (group, { startsAt }) => <AttendanceLink group={group} date={date} startsAt={startsAt} />
              : undefined
          }
        />
      ) : null}
      <ClassSection
        id="personalizadas-dia"
        title="Clases personalizadas"
        classes={bookedToday}
        {...rows}
      />
      {groups.length ? <WeekCalendar groups={groups} showCoaches={false} /> : null}
      <ClassSection
        id="personalizadas-proximas"
        title="Próximas personalizadas"
        classes={booked.filter((item) => item.date >= today && item.date !== date)}
        {...rows}
      />
    </div>
  );
}
