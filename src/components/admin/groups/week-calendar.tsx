import { cn } from "cn";

import { sectionCard } from "@/components/admin/athletes/styles";
import { shellCard, shellSoftText } from "@/components/app-shell/shell-styles";
import { loginLabelText } from "@/components/auth/login-styles";
import { classKey, clashingClasses } from "@/lib/groups/clashes";
import type { Group } from "@/lib/groups/groups";
import { WEEKDAYS, classesOn } from "@/lib/groups/week";

/*
 * "Componentes · escritorio · calendario · Semana": every class of the week, one column
 * per day (brief §6.5 "weekly view of all groups"). The component only exists for desktop;
 * smaller screens keep the day view. A clash is amber as in the artboard and also says
 * "Choque", so it does not depend on color (WCAG 1.4.1).
 */

export const WEEK_TITLE = "Semana";

const card = "m-0 rounded-lg p-2 text-xs leading-[1.4] font-medium wrap-break-word";
const plainCard = cn(card, shellCard, loginLabelText);
const clashCard = cn(
  card,
  "border border-award/40 bg-award/14 text-[color-mix(in_srgb,var(--award)_60%,var(--primary-foreground))]",
);

export function WeekCalendar({ groups }: { groups: Group[] }) {
  const clashing = clashingClasses(groups);

  return (
    <section aria-labelledby="semana" className="hidden flex-col gap-4 xl:flex">
      <h2 id="semana" className={cn("m-0 text-sm leading-[normal] font-semibold", shellSoftText)}>
        {WEEK_TITLE}
      </h2>
      <div className={cn(sectionCard, "grid grid-cols-7 gap-4")}>
        {WEEKDAYS.map(({ value, short, name }) => (
          <div key={value} className="flex min-w-0 flex-col gap-2">
            <h3
              className={cn("m-0 text-center text-[0.8125rem] leading-[normal] font-semibold", shellSoftText)}
              aria-label={name}
            >
              {short}
            </h3>
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {classesOn(groups, value).map((entry) => {
                const key = classKey(entry);
                const clash = clashing.has(key);
                return (
                  <li key={key} className={clash ? clashCard : plainCard}>
                    {entry.slot.startsAt} · {entry.group.name}
                    {clash ? " · Choque" : null}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
