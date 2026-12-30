import { cn } from "cn";
import Link from "next/link";

import {
  listDivider,
  pageSubtitle,
  primaryButton,
  rowMeta,
  rowName,
  secondaryButton,
  sectionCard,
} from "@/components/admin/athletes/styles";
import { badgeTones } from "@/components/payments/styles";
import { ClassSection } from "@/components/personalized/class-list";
import { addDays, mondayOf } from "@/lib/attendance/dates";
import { timeRange } from "@/lib/groups/blocks";
import type { Group } from "@/lib/groups/groups";
import { WEEKDAYS, classesOn } from "@/lib/groups/week";
import { type GroupClassChange, comingChanges } from "@/lib/hours/hours";
import { type PersonalizedClass, academyCancellations, classCount, splitClasses } from "@/lib/personalized/classes";
import { ATHLETE_PERSONALIZED } from "@/lib/personalized/paths";

import { ClassChanges } from "./class-changes";
import { EmptyClasses } from "./empty-classes";

/*
 * "Deportista · movil|tablet|escritorio · mis clases" (brief §5.1), "Lista" view: a row
 * per class of her groups, in week order, with the day and the hours first, and the ones
 * cancelled this week marked. What changed goes first and her personalized classes last
 * (ADR-0038). Not built yet: the "Semana" view and the detail of a group class.
 */

export const CLASSES_SUBTITLE = "Tus clases de esta semana.";

/** "Nivel 1 novato · Gimnasia artística", or "Porras" when the group is the discipline. */
function classMeta({ name, discipline }: Group): string {
  return name === discipline ? name : `${name} · ${discipline}`;
}

export type AthleteClassesProps = {
  groups: Group[];
  /** From Monday of this week on. */
  changes: readonly GroupClassChange[];
  /** From today on, cancelled ones included. */
  personalized: readonly PersonalizedClass[];
  /** Personalized classes she can still book. */
  toBook: number;
  /** "YYYY-MM-DD" in Bogotá. */
  today: string;
};

function PersonalizedCard({ classes, toBook, today }: { classes: readonly PersonalizedClass[]; toBook: number; today: string }) {
  return (
    <>
      <ClassSection
        id="personalizadas"
        title="Clases personalizadas"
        empty={`${classCount(toBook)} por agendar.`}
        classes={classes}
        reader="athlete"
        today={today}
        hrefFor={ATHLETE_PERSONALIZED.detail}
      />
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
    </>
  );
}

export function AthleteClasses({ groups, changes, personalized, toBook, today }: AthleteClassesProps) {
  const hasGroupClasses = groups.some(({ slots }) => slots.length > 0);
  const { upcoming } = splitClasses(personalized, today);
  const cancelled = academyCancellations(personalized, today);
  const coming = comingChanges(changes, today);
  const hasPersonalized = upcoming.length > 0 || toBook > 0;
  if (!hasGroupClasses && !hasPersonalized && coming.length + cancelled.length === 0) return <EmptyClasses />;

  const monday = mondayOf(today);
  const isCancelled = (groupId: string, weekday: number, startsAt: string) =>
    changes.some(
      (change) =>
        change.groupId === groupId && change.date === addDays(monday, weekday - 1) && change.startsAt === startsAt,
    );

  return (
    <div className="flex flex-col gap-6">
      <p className={cn(pageSubtitle, "mt-0")}>{CLASSES_SUBTITLE}</p>
      <ClassChanges changes={coming} cancelled={cancelled} today={today} />
      {hasGroupClasses ? (
        <section className={sectionCard} aria-label="Clases">
          <ul className="m-0 list-none p-0">
            {WEEKDAYS.flatMap(({ value, name: day }) =>
              classesOn(groups, value).map(({ group, slot }) => (
                <li key={`${group.id}-${value}-${slot.startsAt}`} className={cn("flex items-center justify-between gap-4 py-4", listDivider)}>
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className={rowName}>
                      {day} · {timeRange(slot)}
                    </span>
                    <span className={rowMeta}>{classMeta(group)}</span>
                  </span>
                  {isCancelled(group.id, value, slot.startsAt) ? <span className={badgeTones.danger}>Cancelada</span> : null}
                </li>
              )),
            )}
          </ul>
        </section>
      ) : null}
      {hasPersonalized ? <PersonalizedCard classes={upcoming} toBook={toBook} today={today} /> : null}
    </div>
  );
}
