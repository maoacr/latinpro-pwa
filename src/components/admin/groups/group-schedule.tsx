import { cn } from "cn";
import Link from "next/link";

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
import { DayBlocks } from "@/components/schedule/day-blocks";
import { DayFilter } from "@/components/schedule/day-filter";
import { WeekCalendar } from "@/components/schedule/week-calendar";
import { blocksOn } from "@/lib/groups/blocks";
import type { Group, ScheduleGroup } from "@/lib/groups/groups";
import { GROUPS_PATH, NEW_GROUP_PATH, groupPath } from "@/lib/groups/schema";
import type { Weekday } from "@/lib/groups/week";
import { ACADEMY_HOURS_PATH } from "@/lib/hours/paths";

/*
 * "Admin · movil|tablet|escritorio · horarios" and "horarios vacio": the day filter, the
 * classes of that day and "Nuevo grupo", plus the "Semana" calendar on desktop. Groups
 * that train at the same time share one card, separated by coach, and there are no
 * "Choque" notes (L65) nor rooms (ADR-0036). The page title comes from the shell.
 * Rendered on the server; the filter and "Editar" are links.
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
  day,
  pendingMakeups = 0,
}: {
  groups: ScheduleGroup[];
  day: Weekday;
  /** Cancelled classes that still need a make-up date (L75). */
  pendingMakeups?: number;
}) {
  if (groups.length === 0) return <EmptySchedule />;

  return (
    <div className="flex flex-col gap-6">
      <DayFilter path={GROUPS_PATH} day={day} />
      <DayBlocks
        day={day}
        blocks={blocksOn(groups, day)}
        showCoaches
        action={(group) => <EditLink group={group} />}
      />
      <div className="mt-6 flex flex-col gap-4 md:flex-row">
        <NewGroupLink />
        <AcademyHoursLink pending={pendingMakeups} />
      </div>
      <WeekCalendar groups={groups} showCoaches />
    </div>
  );
}
