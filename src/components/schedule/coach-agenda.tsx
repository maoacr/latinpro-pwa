import { cn } from "cn";

import { pageSubtitle } from "@/components/admin/athletes/styles";
import { blocksOn } from "@/lib/groups/blocks";
import type { ScheduleGroup } from "@/lib/groups/groups";
import { AGENDA_PATH } from "@/lib/groups/schema";
import type { Weekday } from "@/lib/groups/week";

import { DayBlocks } from "./day-blocks";
import { DayFilter } from "./day-filter";
import { EmptyClasses } from "./empty-classes";
import { WeekCalendar } from "./week-calendar";

/*
 * "Entrenador · movil|tablet|escritorio · agenda" (brief §5.2): her week of classes,
 * read-only. The levels she leads at the same time come in one card (L65). No "Libre"
 * rows, no rooms and no clash note (ADR-0036, L65). The page title comes from the shell.
 */

export const AGENDA_SUBTITLE = "Tu semana de clases.";

export function CoachAgenda({ groups, day }: { groups: ScheduleGroup[]; day: Weekday }) {
  if (groups.length === 0) return <EmptyClasses />;

  return (
    <div className="flex flex-col gap-6">
      <p className={cn(pageSubtitle, "mt-0")}>{AGENDA_SUBTITLE}</p>
      <DayFilter path={AGENDA_PATH} day={day} />
      <DayBlocks day={day} blocks={blocksOn(groups, day)} showCoaches={false} />
      <WeekCalendar groups={groups} showCoaches={false} />
    </div>
  );
}
