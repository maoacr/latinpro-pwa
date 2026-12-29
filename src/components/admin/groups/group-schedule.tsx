import { cn } from "cn";
import Link from "next/link";

import {
  adminFocus,
  listDivider,
  pageSubtitle,
  pageTitle,
  primaryButton,
  rowMeta,
  rowName,
  sectionCard,
  warningNote,
} from "@/components/admin/athletes/styles";
import { SegmentedLinks } from "@/components/admin/segmented-links";
import { Icon } from "@/components/app-shell/icons";
import { classKey, clashesOn } from "@/lib/groups/clashes";
import type { Group } from "@/lib/groups/groups";
import { NEW_GROUP_PATH, dayHref, groupPath, levelLabel } from "@/lib/groups/schema";
import { type ClassEntry, WEEKDAYS, type Weekday, classesOn, weekdayName } from "@/lib/groups/week";

import { WeekCalendar } from "./week-calendar";

/*
 * "Admin · movil|tablet|escritorio · horarios" and "horarios vacio": the day filter, the
 * classes of that day with their coach, the "Choque" note and "Nuevo grupo", plus the
 * "Semana" calendar on desktop. No rooms (ADR-0036): the row names the level and the end
 * time instead, and what clashes is the coach. The page title comes from the shell.
 * Rendered on the server; the filter and "Editar" are links.
 */

export const EMPTY_TITLE = "Aún no hay grupos";
export const EMPTY_TEXT = "Crea el primer grupo para empezar a programar las clases.";
export const EMPTY_DAY = "No hay clases este día.";

function NewGroupLink() {
  return (
    <Link href={NEW_GROUP_PATH} className={cn(primaryButton, "w-full md:w-auto")}>
      Nuevo grupo
    </Link>
  );
}

function DayFilter({ day }: { day: Weekday }) {
  return (
    <SegmentedLinks
      label="Día"
      items={WEEKDAYS.map(({ value, short, name }) => ({
        label: short,
        name,
        href: dayHref(value),
        current: value === day,
      }))}
    />
  );
}

function ClassRow({ entry: { group, slot } }: { entry: ClassEntry<Group> }) {
  return (
    <li className={cn("flex items-center justify-between gap-4 py-4", listDivider)}>
      <div className="flex min-w-0 flex-col gap-1">
        <span className={cn(rowName, "block")}>
          {slot.startsAt} · {group.name}
        </span>
        <span className={cn(rowMeta, "block")}>
          {levelLabel(group)} · {group.coachName} · Hasta las {slot.endsAt}
        </span>
      </div>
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
    </li>
  );
}

/** One note per coach and time, even when three classes overlap. */
function ClashNotes({ groups, day }: { groups: Group[]; day: Weekday }) {
  const messages = new Set(
    clashesOn(groups, day).map(
      ({ coachName, time }) => `Choque: ${coachName} tiene dos clases a las ${time} este día. Revisa el horario.`,
    ),
  );
  return [...messages].map((message) => (
    <div key={message} role="note" className={warningNote}>
      {message}
    </div>
  ));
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
      </div>
    </section>
  );
}

export function GroupSchedule({ groups, day }: { groups: Group[]; day: Weekday }) {
  if (groups.length === 0) return <EmptySchedule />;
  const classes = classesOn(groups, day);

  return (
    <div className="flex flex-col gap-6">
      <DayFilter day={day} />
      <section className={sectionCard} aria-label={`Clases del ${weekdayName(day).toLowerCase()}`}>
        {classes.length ? (
          <ul className="m-0 list-none p-0">
            {classes.map((entry) => (
              <ClassRow key={classKey(entry)} entry={entry} />
            ))}
          </ul>
        ) : (
          <p className={cn(rowMeta, "py-4 text-center")}>{EMPTY_DAY}</p>
        )}
      </section>
      <ClashNotes groups={groups} day={day} />
      <div className="mt-6 flex">
        <NewGroupLink />
      </div>
      <WeekCalendar groups={groups} />
    </div>
  );
}
