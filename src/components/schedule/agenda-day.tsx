import { cn } from "cn";
import Link from "@/components/navigation/app-link";
import type { ReactNode } from "react";

import { listDivider, rowMeta, rowName, sectionCard } from "@/components/admin/athletes/styles";
import { shellSoftText } from "@/components/app-shell/shell-styles";
import { rowLink, stateBadge } from "@/components/personalized/styles";
import { longDay } from "@/lib/attendance/dates";
import { athleteCount, timeRange } from "@/lib/groups/blocks";
import type { ScheduleGroup } from "@/lib/groups/groups";
import { type PersonalizedClass, adminClassState, classState, count, withCoach } from "@/lib/personalized/classes";
import { type AgendaBlock, type AgendaDay, type GroupEntry, entriesByCoach, entryNotes } from "@/lib/schedule/agenda";
import { groupShortLabel } from "@/lib/training/scope";

import { ExceptionNotes } from "./exception-notes";
import { StateBadge } from "./state-badge";

/*
 * A day of the admin's "Horarios" and of the coach's "Agenda": what the academy closes, and a
 * card per time (L65) with its groups or its personalized classes, in the order of the day.
 * The admin sees the groups under their coach; the coach already knows who leads them.
 */

export const EMPTY_DAY = "No hay clases este día.";

type Entry = GroupEntry<ScheduleGroup>;
type Block<K extends AgendaBlock<ScheduleGroup>["kind"]> = Extract<AgendaBlock<ScheduleGroup>, { kind: K }>;

export type AgendaDayProps = {
  day: AgendaDay<ScheduleGroup>;
  /** "YYYY-MM-DD" in Bogotá. */
  today: string;
  /** Whether each card says who teaches: only the admin sees more than one coach. */
  showCoaches: boolean;
  /** What each group offers on the right. */
  action?: (entry: Entry) => ReactNode;
  personalizedHref: (id: string) => string;
};

/** "Niveles 2 a 5 · 12 deportistas", without repeating a name that already is the level. */
function groupMeta(group: ScheduleGroup): string {
  const label = groupShortLabel(group);
  return [label === group.name ? null : label, athleteCount(group.athletes)].filter(Boolean).join(" · ");
}

/** "3 grupos · 24 deportistas · 1 cancelada": the cancelled ones do not count as groups that come. */
function groupSummary(entries: readonly Entry[]): string {
  const coming = entries.filter(({ state }) => state !== "cancelled");
  const cancelled = entries.length - coming.length;
  const athletes = coming.reduce((sum, { group }) => sum + group.athletes, 0);
  return [
    coming.length ? `${count(coming.length, "grupo", "grupos")} · ${athleteCount(athletes)}` : null,
    cancelled ? count(cancelled, "cancelada", "canceladas") : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

type GroupRowsProps = {
  entries: readonly Entry[];
  /** Reasons of the closures of the day, already said over the cards. */
  said: ReadonlyArray<string | null>;
  action: AgendaDayProps["action"];
};

function GroupRows({ entries, said, action }: GroupRowsProps) {
  return (
    <ul className="m-0 list-none p-0">
      {entries.map((entry) => {
        const notes = entryNotes(entry, said);
        return (
          <li key={`${entry.group.id}-${entry.state}`} className={cn("flex items-center justify-between gap-4 py-4", listDivider)}>
            <div className="flex min-w-0 flex-col gap-1">
              <span className={rowName}>{entry.group.name}</span>
              <span className={rowMeta}>{groupMeta(entry.group)}</span>
              {notes.map((line) => (
                <span key={line} className={cn(rowMeta, "text-foreground")}>
                  {line}
                </span>
              ))}
            </div>
            <div className="flex shrink-0 flex-col items-end gap-3 md:flex-row md:items-center">
              <StateBadge state={entry.state} />
              {action?.(entry)}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Card({ hours, name, summary, children }: { hours: string; name: string; summary: string; children: ReactNode }) {
  return (
    <section aria-label={`${name} de ${hours}`} className={cn(sectionCard, "flex flex-col gap-4")}>
      <div className="flex flex-col gap-1">
        <h3 className="m-0 text-lg leading-[1.3] font-bold">{hours}</h3>
        <p className={rowMeta}>{summary}</p>
      </div>
      {children}
    </section>
  );
}

function GroupCard({
  block,
  showCoaches,
  ...rows
}: { block: Block<"group">; showCoaches: boolean } & Omit<GroupRowsProps, "entries">) {
  return (
    <Card hours={timeRange(block)} name="Clases" summary={groupSummary(block.entries)}>
      {showCoaches ? (
        entriesByCoach(block.entries).map(({ coachId, coachName, entries }) => (
          <div key={coachId}>
            <h4 className={cn("m-0 text-sm leading-[normal] font-semibold", shellSoftText)}>{coachName}</h4>
            <GroupRows entries={entries} {...rows} />
          </div>
        ))
      ) : (
        <GroupRows entries={block.entries} {...rows} />
      )}
    </Card>
  );
}

function PersonalizedRow({ item, today, showCoach, href }: { item: PersonalizedClass; today: string; showCoach: boolean; href: string }) {
  // Only the agenda of the academy says who gives each one.
  const state = showCoach ? adminClassState(item, today) : classState(item, today);
  return (
    <li className={listDivider}>
      <Link href={href} className={rowLink}>
        <span className="flex min-w-0 flex-col gap-1">
          <span className={rowName}>{item.athleteName}</span>
          {showCoach ? <span className={rowMeta}>{withCoach(item)}</span> : null}
        </span>
        <span className={stateBadge(state.tone)}>{state.label}</span>
      </Link>
    </li>
  );
}

export function AgendaDayView({ day, today, showCoaches, action, personalizedHref }: AgendaDayProps) {
  const { date, exceptions, blocks } = day;
  const said = exceptions.map(({ reason }) => reason);
  return (
    <section aria-label={longDay(date)} className="flex flex-col gap-4">
      <ExceptionNotes exceptions={exceptions} />
      {blocks.map((block) =>
        block.kind === "group" ? (
          <GroupCard key={block.key} block={block} showCoaches={showCoaches} said={said} action={action} />
        ) : (
          <Card
            key={block.key}
            hours={timeRange(block)}
            name="Personalizadas"
            summary={count(block.classes.length, "clase personalizada", "clases personalizadas")}
          >
            <ul className="m-0 list-none p-0">
              {block.classes.map((item) => (
                <PersonalizedRow key={item.id} item={item} today={today} showCoach={showCoaches} href={personalizedHref(item.id)} />
              ))}
            </ul>
          </Card>
        ),
      )}
      {blocks.length ? null : (
        <div className={sectionCard}>
          <p className={cn(rowMeta, "py-4 text-center")}>{EMPTY_DAY}</p>
        </div>
      )}
    </section>
  );
}
