import { cn } from "cn";
import Link from "next/link";

import { shellFocus, shellSoftText } from "@/components/app-shell/shell-styles";
import { longDay } from "@/lib/attendance/dates";
import type { Weekday } from "@/lib/groups/week";
import type { AgendaDay } from "@/lib/schedule/agenda";
import { type WeekState, shortDay, weekHref } from "@/lib/schedule/week";

/*
 * "Componentes · movil · calendario · Vista de día": the days of the week with their date.
 * The artboard draws five; the seven fit on a phone with the number under the day.
 */
export function DayStrip({
  path,
  days,
  day,
  className,
  ...week
}: WeekState & { path: string; days: ReadonlyArray<AgendaDay<unknown>>; day: Weekday; className?: string }) {
  return (
    <div
      role="group"
      aria-label="Día"
      className={cn(
        "grid grid-cols-7 gap-1 rounded-[1.25rem] bg-primary-foreground/5 p-1 md:flex md:w-fit md:rounded-full",
        className,
      )}
    >
      {days.map(({ date, weekday }) => {
        const { short, number } = shortDay(date);
        const isCurrent = weekday === day;
        return (
          <Link
            key={date}
            href={weekHref(path, week, weekday)}
            aria-label={longDay(date)}
            aria-current={isCurrent ? "true" : undefined}
            className={cn(
              "flex h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl text-[0.8125rem] leading-[normal] font-semibold no-underline md:h-9 md:flex-row md:gap-1 md:rounded-full md:px-3",
              isCurrent ? "bg-primary/35 text-primary-foreground" : shellSoftText,
              shellFocus,
            )}
          >
            <span>{short}</span>
            <span>{number}</span>
          </Link>
        );
      })}
    </div>
  );
}
