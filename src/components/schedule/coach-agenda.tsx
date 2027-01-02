import { cn } from "cn";
import Link from "@/components/navigation/app-link";

import { adminFocus, pageSubtitle, secondaryButton } from "@/components/admin/athletes/styles";
import { COACH_ATTENDANCE_PATH, classHref } from "@/lib/attendance/classes";
import { addDays, mondayOf } from "@/lib/attendance/dates";
import { ClassSection } from "@/components/personalized/class-list";
import type { ScheduleGroup } from "@/lib/groups/groups";
import { AGENDA_PATH } from "@/lib/groups/schema";
import type { Weekday } from "@/lib/groups/week";
import { type GroupClassChange, comingChanges } from "@/lib/hours/hours";
import { COACH_HOURS_PATH } from "@/lib/hours/paths";
import { type PersonalizedClass, coachCancellations } from "@/lib/personalized/classes";
import { coachClassPath } from "@/lib/personalized/paths";
import type { AgendaDay } from "@/lib/schedule/agenda";
import { weekHref } from "@/lib/schedule/week";

import { AgendaDayView } from "./agenda-day";
import { AgendaWeek } from "./agenda-week";
import { ClassChanges } from "./class-changes";
import { DayStrip } from "./day-strip";
import { EmptyClasses } from "./empty-classes";

/*
 * "Entrenador · movil|tablet|escritorio · agenda" (brief §5.4): her groups and her personalized
 * classes of this week, each group class leading to its attendance. The levels she leads at the
 * same time come in one card (L65). No "Libre" rows, no rooms and no clash note (ADR-0036, L65).
 * What changed goes first, and the personalized classes of the following weeks last, because
 * athletes book beyond this one (ADR-0038). The page title comes from the shell.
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

/** The hours the admin gave her (ADR-0038): the agenda says when she has classes, not when she can. */
function MyHoursLink() {
  return (
    <div className="flex">
      <Link href={COACH_HOURS_PATH} className={cn(secondaryButton, "w-full md:w-auto")}>
        Mis horas
      </Link>
    </div>
  );
}

export function CoachAgenda({
  days,
  personalized,
  changes,
  day,
  today,
}: {
  /** This week, from Monday. */
  days: ReadonlyArray<AgendaDay<ScheduleGroup>>;
  /** From Monday of this week on, cancelled ones included. */
  personalized: readonly PersonalizedClass[];
  changes: readonly GroupClassChange[];
  day: Weekday;
  /** "YYYY-MM-DD" in Bogotá. */
  today: string;
}) {
  const coming = comingChanges(changes, today);
  const cancelled = coachCancellations(personalized, today);
  const nextWeek = addDays(mondayOf(today), 7);
  const following = personalized.filter(({ status, date }) => status === "scheduled" && date >= nextWeek);
  if (days.every(({ blocks }) => blocks.length === 0) && following.length + coming.length + cancelled.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <EmptyClasses />
        <MyHoursLink />
      </div>
    );
  }
  const week = { monday: mondayOf(today), today };

  return (
    <div className="flex flex-col gap-6">
      <p className={cn(pageSubtitle, "mt-0")}>{AGENDA_SUBTITLE}</p>
      <ClassChanges changes={coming} cancelled={cancelled} reader="coach" today={today} />
      <AgendaWeek
        days={days}
        today={today}
        showCoaches={false}
        dayHref={({ weekday }) => weekHref(AGENDA_PATH, week, weekday)}
        personalizedHref={coachClassPath}
        personalizedName={({ athleteName }) => athleteName}
      />
      <DayStrip path={AGENDA_PATH} days={days} day={day} {...week} />
      <AgendaDayView
        day={days[day - 1]}
        today={today}
        showCoaches={false}
        action={({ group, date, startsAt, state }) =>
          state !== "cancelled" && date <= today ? <AttendanceLink group={group} date={date} startsAt={startsAt} /> : null
        }
        personalizedHref={coachClassPath}
      />
      <ClassSection
        id="personalizadas-proximas"
        title="Próximas personalizadas"
        classes={following}
        reader="coach"
        today={today}
        hrefFor={coachClassPath}
      />
      <MyHoursLink />
    </div>
  );
}
