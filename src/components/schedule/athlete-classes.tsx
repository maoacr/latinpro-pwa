import { cn } from "cn";

import { listDivider, pageSubtitle, rowMeta, rowName, sectionCard } from "@/components/admin/athletes/styles";
import { timeRange } from "@/lib/groups/blocks";
import type { Group } from "@/lib/groups/groups";
import { WEEKDAYS, classesOn } from "@/lib/groups/week";

import { EmptyClasses } from "./empty-classes";

/*
 * "Deportista · movil|tablet|escritorio · mis clases" (brief §5.1), "Lista" view: a row
 * per class of her groups, in week order, with the day and the hours first. Not built
 * yet: the "Semana" view, the group or personalized filter and the class detail.
 */

export const CLASSES_SUBTITLE = "Tus clases de esta semana.";

/** "Nivel 1 novato · Gimnasia artística", or "Porras" when the group is the discipline. */
function classMeta({ name, discipline }: Group): string {
  return name === discipline ? name : `${name} · ${discipline}`;
}

export function AthleteClasses({ groups }: { groups: Group[] }) {
  if (groups.every(({ slots }) => slots.length === 0)) return <EmptyClasses />;

  return (
    <div className="flex flex-col gap-6">
      <p className={cn(pageSubtitle, "mt-0")}>{CLASSES_SUBTITLE}</p>
      <section className={sectionCard} aria-label="Clases">
        <ul className="m-0 list-none p-0">
          {WEEKDAYS.flatMap(({ value, name: day }) =>
            classesOn(groups, value).map(({ group, slot }) => (
              <li key={`${group.id}-${value}-${slot.startsAt}`} className={cn("flex flex-col gap-1 py-4", listDivider)}>
                <span className={cn(rowName, "block")}>
                  {day} · {timeRange(slot)}
                </span>
                <span className={cn(rowMeta, "block")}>{classMeta(group)}</span>
              </li>
            )),
          )}
        </ul>
      </section>
    </div>
  );
}
