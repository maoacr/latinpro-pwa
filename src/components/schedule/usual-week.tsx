import { cn } from "cn";

import { listDivider, rowMeta, rowName } from "@/components/admin/athletes/styles";
import { timeRange } from "@/lib/groups/blocks";
import { type Slot, WEEKDAYS } from "@/lib/groups/week";

/** The hours of each day of a usual week, only to read. `closedLabel`: what a day without hours says. */
export function UsualWeek({ hours, closedLabel }: { hours: readonly Slot[]; closedLabel: string }) {
  return (
    <ul className="m-0 list-none p-0">
      {WEEKDAYS.map(({ value, name }) => {
        const ranges = hours.filter(({ weekday }) => weekday === value);
        return (
          <li key={value} className={cn("grid grid-cols-[6rem_minmax(0,1fr)] items-baseline gap-4 py-4", listDivider)}>
            <span className={rowName}>{name}</span>
            {ranges.length ? (
              <span className="flex flex-col gap-1 md:flex-row md:gap-6">
                {ranges.map((range) => (
                  <span key={range.startsAt} className="text-[0.9375rem] leading-[normal] font-medium tabular-nums">
                    {timeRange(range)}
                  </span>
                ))}
              </span>
            ) : (
              <span className={rowMeta}>{closedLabel}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
