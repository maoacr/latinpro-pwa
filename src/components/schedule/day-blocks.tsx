import { cn } from "cn";
import type { ReactNode } from "react";

import { listDivider, rowMeta, rowName, sectionCard } from "@/components/admin/athletes/styles";
import { shellSoftText } from "@/components/app-shell/shell-styles";
import { type ClassBlock, athleteCount, blockSummary, groupsByCoach, timeRange } from "@/lib/groups/blocks";
import type { ScheduleGroup } from "@/lib/groups/groups";
import { type Weekday, weekdayName } from "@/lib/groups/week";
import { scopeShortLabel } from "@/lib/training/scope";

/*
 * The classes of a day in one card per time (L65), shared by the admin's "Horarios" and
 * the coach's "Agenda": the hours and totals first, then a row per group as in the
 * artboards. The admin sees the groups under their coach; the coach already knows who
 * leads them.
 */

export const EMPTY_DAY = "No hay clases este día.";

type RowAction = (group: ScheduleGroup, block: ClassBlock<ScheduleGroup>) => ReactNode;

/** "Nivel 2 · 12 deportistas", without repeating a name that already is the level. */
function groupMeta(group: ScheduleGroup): string {
  const label = scopeShortLabel(group);
  return [label === group.name ? null : label, athleteCount(group.athletes)].filter(Boolean).join(" · ");
}

function GroupRows({ groups, action }: { groups: ScheduleGroup[]; action?: (group: ScheduleGroup) => ReactNode }) {
  return (
    <ul className="m-0 list-none p-0">
      {groups.map((group) => (
        <li key={group.id} className={cn("flex items-center justify-between gap-4 py-4", listDivider)}>
          <div className="flex min-w-0 flex-col gap-1">
            <span className={cn(rowName, "block")}>{group.name}</span>
            <span className={cn(rowMeta, "block")}>{groupMeta(group)}</span>
          </div>
          {action?.(group)}
        </li>
      ))}
    </ul>
  );
}

function BlockCard({
  block,
  showCoaches,
  action,
}: {
  block: ClassBlock<ScheduleGroup>;
  showCoaches: boolean;
  action?: RowAction;
}) {
  const hours = timeRange(block);
  const rowAction = action && ((group: ScheduleGroup) => action(group, block));
  return (
    <section aria-label={`Clases de ${hours}`} className={cn(sectionCard, "flex flex-col gap-4")}>
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-lg leading-[1.3] font-bold">{hours}</h2>
        <p className={rowMeta}>{blockSummary(block.groups)}</p>
      </div>
      {showCoaches ? (
        groupsByCoach(block.groups).map(({ coachId, coachName, groups }) => (
          <div key={coachId}>
            <h3 className={cn("m-0 text-sm leading-[normal] font-semibold", shellSoftText)}>{coachName}</h3>
            <GroupRows groups={groups} action={rowAction} />
          </div>
        ))
      ) : (
        <GroupRows groups={block.groups} action={rowAction} />
      )}
    </section>
  );
}

export function DayBlocks({
  day,
  blocks,
  showCoaches,
  action,
}: {
  day: Weekday;
  blocks: ClassBlock<ScheduleGroup>[];
  /** Whether each block separates its groups by coach. */
  showCoaches: boolean;
  /** What each row offers on the right; none makes the list read-only. */
  action?: RowAction;
}) {
  return (
    <section aria-label={`Clases del ${weekdayName(day).toLowerCase()}`} className="flex flex-col gap-4">
      {blocks.length ? (
        blocks.map((block) => <BlockCard key={block.key} block={block} showCoaches={showCoaches} action={action} />)
      ) : (
        <div className={sectionCard}>
          <p className={cn(rowMeta, "py-4 text-center")}>{EMPTY_DAY}</p>
        </div>
      )}
    </section>
  );
}
