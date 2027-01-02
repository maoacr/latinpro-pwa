import { cn } from "cn";
import Link from "@/components/navigation/app-link";

import {
  adminFocus,
  pageSubtitle,
  pageTitle,
  primaryButton,
  secondaryButton,
  sectionCard,
} from "@/components/admin/athletes/styles";
import { Icon } from "@/components/app-shell/icons";
import { badgeTones } from "@/components/payments/styles";
import { AgendaDayView } from "@/components/schedule/agenda-day";
import { AgendaWeek } from "@/components/schedule/agenda-week";
import { DayStrip } from "@/components/schedule/day-strip";
import { WeekNav } from "@/components/schedule/week-nav";
import type { Group, ScheduleGroup } from "@/lib/groups/groups";
import { GROUPS_PATH, NEW_GROUP_PATH, groupPath } from "@/lib/groups/schema";
import type { Weekday } from "@/lib/groups/week";
import { ACADEMY_HOURS_PATH } from "@/lib/hours/paths";
import { ADMIN_PERSONALIZED } from "@/lib/personalized/paths";
import type { AgendaDay } from "@/lib/schedule/agenda";
import { weekHref } from "@/lib/schedule/week";

/*
 * "Admin · movil|tablet|escritorio · horarios" and "horarios vacio" as the only calendar of
 * the academy: the groups and the personalized classes of a week with its closures, cancelled
 * classes and make-ups (ADR-0038). On desktop the whole week goes first, and at every size the
 * chosen day. Groups that train at the same time share one card, separated by coach, and there
 * are no "Choque" notes (L65) nor rooms (ADR-0036). The page title comes from the shell.
 * Rendered on the server; the week, the days and "Editar" are links.
 */

export const EMPTY_TITLE = "Aún no hay grupos";
export const EMPTY_TEXT = "Crea el primer grupo para empezar a programar las clases.";

function NewGroupLink() {
  return (
    <Link href={NEW_GROUP_PATH} className={cn(primaryButton, "w-full md:w-auto")}>
      Nuevo grupo
    </Link>
  );
}

/** Usual week, closures and make-ups (ADR-0038); `pending`: classes still without a make-up date. */
function AcademyHoursLink({ pending }: { pending: number }) {
  return (
    <Link href={ACADEMY_HOURS_PATH} className={cn(secondaryButton, "w-full gap-2 md:w-auto")}>
      Horario de la academia
      {pending > 0 ? <span className={badgeTones.award}>{`${pending} por reponer`}</span> : null}
    </Link>
  );
}

function EditLink({ group }: { group: Group }) {
  return (
    <Link
      href={groupPath(group.id)}
      aria-label={`Editar ${group.name}`}
      className={cn(
        "shrink-0 rounded-lg text-[0.9375rem] leading-[normal] font-semibold text-accent no-underline",
        adminFocus,
      )}
    >
      Editar
    </Link>
  );
}

function EmptySchedule() {
  return (
    <section className={sectionCard} aria-labelledby="horarios-vacio">
      <div className="flex flex-col items-center gap-4 p-6 text-center">
        <Icon name="clock" className="size-10 text-muted-foreground" />
        <div>
          <h2 id="horarios-vacio" className={cn(pageTitle, "md:text-[1.75rem]")}>
            {EMPTY_TITLE}
          </h2>
          <p className={pageSubtitle}>{EMPTY_TEXT}</p>
        </div>
        <NewGroupLink />
        <AcademyHoursLink pending={0} />
      </div>
    </section>
  );
}

export function GroupSchedule({
  groups,
  days,
  day,
  monday,
  today,
  pendingMakeups = 0,
}: {
  groups: readonly ScheduleGroup[];
  /** The seven days of the week that starts on `monday`. */
  days: ReadonlyArray<AgendaDay<ScheduleGroup>>;
  day: Weekday;
  monday: string;
  /** "YYYY-MM-DD" in Bogotá. */
  today: string;
  /** Cancelled classes that still need a make-up date (L75). */
  pendingMakeups?: number;
}) {
  if (groups.length === 0 && days.every(({ blocks }) => blocks.length === 0)) return <EmptySchedule />;
  const week = { monday, today };

  return (
    <div className="flex flex-col gap-6">
      <WeekNav path={GROUPS_PATH} {...week} />
      <AgendaWeek
        days={days}
        today={today}
        showCoaches
        dayHref={({ weekday }) => weekHref(GROUPS_PATH, week, weekday)}
        personalizedHref={ADMIN_PERSONALIZED.detail}
        personalizedName={({ athleteName }) => athleteName}
      />
      <DayStrip path={GROUPS_PATH} days={days} day={day} {...week} />
      <AgendaDayView
        day={days[day - 1]}
        today={today}
        showCoaches
        action={({ group }) => <EditLink group={group} />}
        personalizedHref={ADMIN_PERSONALIZED.detail}
      />
      <div className="mt-6 flex flex-col gap-4 md:flex-row">
        <NewGroupLink />
        <AcademyHoursLink pending={pendingMakeups} />
      </div>
    </div>
  );
}
