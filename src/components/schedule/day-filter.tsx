import { SegmentedLinks } from "@/components/admin/segmented-links";
import { dayHref } from "@/lib/groups/schema";
import { WEEKDAYS, type Weekday } from "@/lib/groups/week";

/** Designed day filter of the schedules, with the seven days of the week. */
export function DayFilter({ path, day }: { path: string; day: Weekday }) {
  return (
    <SegmentedLinks
      label="Día"
      items={WEEKDAYS.map(({ value, short, name }) => ({
        label: short,
        name,
        href: dayHref(value, path),
        current: value === day,
      }))}
    />
  );
}
