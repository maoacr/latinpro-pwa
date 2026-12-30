import { cn } from "cn";

import { sectionCard } from "@/components/admin/athletes/styles";
import { shellCard, shellSoftText } from "@/components/app-shell/shell-styles";
import { loginLabelText } from "@/components/auth/login-styles";
import { blocksOn, groupsByCoach, timeRange } from "@/lib/groups/blocks";
import type { ScheduleGroup } from "@/lib/groups/groups";
import { WEEKDAYS } from "@/lib/groups/week";

/*
 * "Componentes · escritorio · calendario · Semana" and "Entrenador · escritorio ·
 * agenda": the whole week, one column per day and one card per time (L65). The component
 * only exists for desktop; smaller screens keep the day view.
 */

export const WEEK_TITLE = "Semana";

const card = cn(
  "m-0 flex flex-col gap-2 rounded-lg p-2 text-xs leading-[1.4] font-medium wrap-break-word",
  shellCard,
  loginLabelText,
);

const namesOf = (groups: readonly ScheduleGroup[]) => groups.map(({ name }) => name).join(", ");

export function WeekCalendar({ groups, showCoaches }: { groups: ScheduleGroup[]; showCoaches: boolean }) {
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
              {blocksOn(groups, value).map((block) => (
                <li key={block.key} className={card}>
                  <span className="font-bold">{timeRange(block)}</span>
                  {showCoaches ? (
                    groupsByCoach(block.groups).map(({ coachId, coachName, groups: coached }) => (
                      <span key={coachId}>
                        <span className="block font-semibold">{coachName}</span>
                        <span className="block">{namesOf(coached)}</span>
                      </span>
                    ))
                  ) : (
                    <span>{namesOf(block.groups)}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
