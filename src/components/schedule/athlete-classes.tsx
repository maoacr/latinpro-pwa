import { cn } from "cn";
import Link from "@/components/navigation/app-link";

import {
  listDivider,
  pageSubtitle,
  primaryButton,
  rowMeta,
  rowName,
  secondaryButton,
  sectionCard,
} from "@/components/admin/athletes/styles";
import { SegmentedLinks } from "@/components/admin/segmented-links";
import { Icon } from "@/components/app-shell/icons";
import { ClassSection } from "@/components/personalized/class-list";
import { rowLink } from "@/components/personalized/styles";
import { isoWeekday } from "@/lib/attendance/dates";
import { timeRange } from "@/lib/groups/blocks";
import type { Group } from "@/lib/groups/groups";
import { type Weekday, weekdayName } from "@/lib/groups/week";
import { type GroupClassChange, comingChanges } from "@/lib/hours/hours";
import { type PersonalizedClass, academyCancellations, classCount, splitClasses } from "@/lib/personalized/classes";
import { ATHLETE_PERSONALIZED } from "@/lib/personalized/paths";
import { type AgendaDay, type GroupEntry, groupEntries } from "@/lib/schedule/agenda";
import {
  CLASS_FILTERS,
  type MyClassesView,
  filterDays,
  groupClassHref,
  myClassesHref,
  viewParams,
} from "@/lib/schedule/my-classes";
import { MY_CLASSES_PATH } from "@/lib/schedule/paths";

import { AgendaWeek } from "./agenda-week";
import { ClassChanges } from "./class-changes";
import { DayStrip } from "./day-strip";
import { EmptyClasses } from "./empty-classes";
import { ExceptionNotes } from "./exception-notes";
import { StateBadge } from "./state-badge";
import { WeekNav } from "./week-nav";

/*
 * "Deportista · movil|tablet|escritorio · mis clases [vacio]" (brief §4.2): "Lista", a row per
 * class of her groups this week and then her personalized ones, or "Semana", with the calendar
 * of "Componentes · calendario": a day at a time on phones and tablets, and the seven days on
 * desktop. What changed goes first (ADR-0038). Every class leads to its detail. No rooms
 * (ADR-0036).
 */

export const CLASSES_SUBTITLE = "Tus clases de esta semana.";
export const NO_GROUP_CLASSES = "No tienes clases de grupo esta semana.";
export const NO_CLASSES_DAY = "No tienes clases este día.";
export const NO_CLASSES_WEEK = "No tienes clases esta semana.";
export const NOTHING_BOOKED = "No tienes clases personalizadas agendadas.";

/** "Nivel 1 novato · Gimnasia artística", or "Porras" when the group is the discipline. */
function classMeta({ name, discipline }: Group): string {
  return name === discipline ? name : `${name} · ${discipline}`;
}

export type AthleteClassesProps = {
  view: MyClassesView;
  /** The week of `view`, from Monday. */
  days: ReadonlyArray<AgendaDay<Group>>;
  /** From Monday of this week on. */
  changes: readonly GroupClassChange[];
  /** From Monday of this week on, cancelled ones included. */
  personalized: readonly PersonalizedClass[];
  /** Personalized classes she can still book. */
  toBook: number;
};

function Row({ href, name, meta, children }: { href: string; name: string; meta: string; children?: React.ReactNode }) {
  return (
    <li className={listDivider}>
      <Link href={href} className={rowLink}>
        <span className="flex min-w-0 flex-col gap-1">
          <span className={rowName}>{name}</span>
          <span className={rowMeta}>{meta}</span>
        </span>
        <span className="flex shrink-0 items-center gap-3">
          {children}
          <Icon name="chevron" className="size-4.5 text-muted-foreground" />
        </span>
      </Link>
    </li>
  );
}

const Note = ({ children }: { children: string }) => <p className={cn(rowMeta, "py-4 text-center")}>{children}</p>;

/** "Lista" and "Semana", and the kinds of class of the "vacio" artboard. */
function Controls({ view }: { view: MyClassesView }) {
  return (
    <div className="flex flex-col gap-4">
      <SegmentedLinks
        wide
        label="Vista"
        items={[
          { label: "Lista", href: myClassesHref({ ...view, isWeek: false }), current: !view.isWeek },
          { label: "Semana", href: myClassesHref({ ...view, isWeek: true }), current: view.isWeek },
        ]}
      />
      <SegmentedLinks
        wide
        label="Tipo de clase"
        items={CLASS_FILTERS.map(({ value, label }) => ({
          label,
          href: myClassesHref({ ...view, filter: value }),
          current: value === view.filter,
        }))}
      />
    </div>
  );
}

function GroupList({ entries, view }: { entries: ReadonlyArray<GroupEntry<Group>>; view: MyClassesView }) {
  return (
    <section className={sectionCard} aria-label="Clases de grupo">
      {entries.length ? (
        <ul className="m-0 list-none p-0">
          {entries.map((entry) => (
            <Row
              key={`${entry.group.id}-${entry.date}-${entry.startsAt}-${entry.state}`}
              href={groupClassHref({ ...entry, groupId: entry.group.id }, view)}
              name={`${weekdayName(isoWeekday(entry.date) as Weekday)} · ${timeRange(entry)}`}
              meta={classMeta(entry.group)}
            >
              <StateBadge state={entry.state} />
            </Row>
          ))}
        </ul>
      ) : (
        <Note>{NO_GROUP_CLASSES}</Note>
      )}
    </section>
  );
}

function DayCard({ day, view }: { day: AgendaDay<Group>; view: MyClassesView }) {
  return (
    <section className={sectionCard} aria-label={`Clases del ${weekdayName(day.weekday).toLowerCase()}`}>
      {day.blocks.length ? (
        <ul className="m-0 list-none p-0">
          {day.blocks.flatMap((block) =>
            block.kind === "group"
              ? block.entries.map((entry) => (
                  <Row
                    key={`${block.key}-${entry.group.id}-${entry.state}`}
                    href={groupClassHref({ ...entry, groupId: entry.group.id }, view)}
                    name={timeRange(block)}
                    meta={classMeta(entry.group)}
                  >
                    <StateBadge state={entry.state} />
                  </Row>
                ))
              : block.classes.map((item) => (
                  <Row
                    key={item.id}
                    href={ATHLETE_PERSONALIZED.detail(item.id)}
                    name={timeRange(block)}
                    meta={`Clase personalizada · con ${item.coachName}`}
                  />
                )),
          )}
        </ul>
      ) : (
        <Note>{NO_CLASSES_DAY}</Note>
      )}
    </section>
  );
}

function WeekView({ days, view }: { days: ReadonlyArray<AgendaDay<Group>>; view: MyClassesView }) {
  const week = { monday: view.monday, today: view.today, params: viewParams(view) };
  const day = days[view.day - 1];
  return (
    <>
      <WeekNav path={MY_CLASSES_PATH} {...week} />
      <AgendaWeek
        days={days}
        today={view.today}
        showCoaches={false}
        groupHref={(entry) => groupClassHref({ ...entry, groupId: entry.group.id }, view)}
        personalizedHref={ATHLETE_PERSONALIZED.detail}
        personalizedName={({ coachName }) => `Con ${coachName}`}
      />
      {days.some(({ blocks }) => blocks.length > 0) ? null : (
        <p className={cn(rowMeta, "hidden text-center xl:block")}>{NO_CLASSES_WEEK}</p>
      )}
      <div className="flex flex-col gap-4 xl:hidden">
        <DayStrip path={MY_CLASSES_PATH} days={days} day={view.day} {...week} />
        <ExceptionNotes exceptions={day.exceptions} />
        <DayCard day={day} view={view} />
      </div>
    </>
  );
}

function PersonalizedButtons({ toBook }: { toBook: number }) {
  return (
    <div className="flex flex-col gap-4 md:flex-row">
      {toBook > 0 ? (
        <Link href={ATHLETE_PERSONALIZED.book} className={cn(primaryButton, "w-full md:w-auto")}>
          Agendar clase
        </Link>
      ) : null}
      <Link href={ATHLETE_PERSONALIZED.list} className={cn(secondaryButton, "w-full md:w-auto")}>
        Ver mis personalizadas
      </Link>
    </div>
  );
}

export function AthleteClasses({ view, days: allDays, changes, personalized, toBook }: AthleteClassesProps) {
  const { today, filter } = view;
  const withGroups = filter !== "personalizadas";
  const withPersonalized = filter !== "grupales";
  const { upcoming } = splitClasses(personalized, today);
  const cancelled = academyCancellations(personalized, today);
  const coming = comingChanges(changes, today);
  const hasPersonalized = upcoming.length > 0 || toBook > 0;
  const days = filterDays(allDays, filter);
  const entries = groupEntries(days);
  const isEmpty =
    allDays.every(({ blocks }) => blocks.length === 0) && !hasPersonalized && coming.length + cancelled.length === 0;

  return (
    <div className="flex flex-col gap-6">
      {view.isWeek ? null : <p className={cn(pageSubtitle, "mt-0")}>{CLASSES_SUBTITLE}</p>}
      <Controls view={view} />
      {isEmpty && !view.isWeek ? (
        <EmptyClasses />
      ) : (
        <>
          <ClassChanges changes={withGroups ? coming : []} cancelled={withPersonalized ? cancelled : []} today={today} />
          {view.isWeek ? <WeekView days={days} view={view} /> : null}
          {!view.isWeek && withGroups && (entries.length > 0 || filter === "grupales") ? (
            <GroupList entries={entries} view={view} />
          ) : null}
          {!view.isWeek && withPersonalized && (hasPersonalized || filter === "personalizadas") ? (
            <ClassSection
              id="personalizadas"
              title="Clases personalizadas"
              empty={toBook > 0 ? `${classCount(toBook)} por agendar.` : NOTHING_BOOKED}
              classes={upcoming}
              reader="athlete"
              today={today}
              hrefFor={ATHLETE_PERSONALIZED.detail}
            />
          ) : null}
          {withPersonalized && (hasPersonalized || filter === "personalizadas") ? <PersonalizedButtons toBook={toBook} /> : null}
        </>
      )}
    </div>
  );
}
