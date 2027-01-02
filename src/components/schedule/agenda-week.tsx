import { cn } from "cn";
import Link from "@/components/navigation/app-link";
import type { ReactNode } from "react";

import { sectionCard } from "@/components/admin/athletes/styles";
import { shellCard, shellCyanText, shellDangerText, shellFocus, shellSoftText } from "@/components/app-shell/shell-styles";
import { loginLabelText } from "@/components/auth/login-styles";
import { longDay } from "@/lib/attendance/dates";
import { timeRange } from "@/lib/groups/blocks";
import { type HoursException, exceptionHours } from "@/lib/hours/hours";
import { type PersonalizedClass, withCoach } from "@/lib/personalized/classes";
import {
  type AgendaDay,
  type AgendaGroup,
  type GroupClassState,
  type GroupEntry,
  STATE_LABEL,
  entriesByCoach,
} from "@/lib/schedule/agenda";
import { shortDay } from "@/lib/schedule/week";

/*
 * "Componentes · escritorio · calendario · Semana" and "Entrenador · escritorio · agenda":
 * the whole week, one column per day and one card per time (L65), with the personalized
 * classes in the accent color and the closures in the award one. Only for desktop: smaller
 * screens keep the day view.
 */

export const WEEK_TITLE = "Semana";

const cardBase = "m-0 flex flex-col gap-1 rounded-lg p-2 text-xs leading-[1.4] font-medium wrap-break-word";
const groupCard = cn(cardBase, shellCard, loginLabelText);
const personalizedCard = cn(cardBase, "border border-accent/30 bg-accent/12", loginLabelText);
const exceptionCard = {
  closed: cn(
    cardBase,
    "border border-award/40 bg-award/14 text-[color-mix(in_srgb,var(--award)_60%,var(--primary-foreground))]",
  ),
  open: cn(cardBase, "border border-accent/30 bg-primary/14", shellCyanText),
};
const cardLink = cn("block min-h-6 rounded-md text-foreground no-underline hover:underline", shellFocus);

type WeekGroup = AgendaGroup & { coachId: string; coachName: string };

export type AgendaWeekProps<G> = {
  days: ReadonlyArray<AgendaDay<G>>;
  /** "YYYY-MM-DD" in Bogotá. */
  today: string;
  /** Whether each card says who teaches. */
  showCoaches: boolean;
  /** The day under the calendar; without it the headings are not links. */
  dayHref?: (day: AgendaDay<G>) => string;
  groupHref?: (entry: GroupEntry<G>) => string;
  personalizedHref: (id: string) => string;
  /** Whoever reads it already knows one of the names. */
  personalizedName: (item: PersonalizedClass) => string;
};

function DayHeading({ date, today, href }: { date: string; today: string; href?: string }) {
  const { short, number } = shortDay(date);
  const isToday = date === today;
  const label = longDay(date);
  return (
    <h3 className="m-0 text-center text-[0.8125rem] leading-6 font-semibold">
      {href ? (
        <Link
          href={href}
          aria-label={label}
          aria-current={isToday ? "date" : undefined}
          className={cn("block rounded-lg no-underline", isToday ? shellCyanText : shellSoftText, shellFocus)}
        >
          {`${short} ${number}`}
        </Link>
      ) : (
        <span aria-current={isToday ? "date" : undefined} className={isToday ? shellCyanText : shellSoftText}>
          {`${short} ${number}`}
        </span>
      )}
    </h3>
  );
}

function ExceptionCard({ item }: { item: HoursException }) {
  return (
    <li className={exceptionCard[item.kind]}>
      <span className="font-bold">{item.kind === "closed" ? "Cerrada" : "Horas extra"}</span>
      {item.startsAt ? <span>{exceptionHours(item)}</span> : null}
      {item.reason ? <span>{item.reason}</span> : null}
    </li>
  );
}

function StateText({ state }: { state: Exclude<GroupClassState, "usual"> }) {
  return (
    <span className={cn("block font-semibold", state === "cancelled" ? shellDangerText : shellCyanText)}>
      {STATE_LABEL[state]}
    </span>
  );
}

/** A card whose groups are all cancelled says it once, under its hours. */
const isAllCancelled = (entries: ReadonlyArray<GroupEntry<unknown>>) =>
  entries.length > 1 && entries.every(({ state }) => state === "cancelled");

function GroupName<G extends AgendaGroup>({ entry, withState, href }: { entry: GroupEntry<G>; withState: boolean; href?: string }) {
  const { state, group } = entry;
  const text = (
    <>
      <span className="block">{group.name}</span>
      {withState && state !== "usual" ? <StateText state={state} /> : null}
    </>
  );
  return href ? (
    <Link href={href} className={cardLink}>
      {text}
    </Link>
  ) : (
    <span className="block">{text}</span>
  );
}

export function AgendaWeek<G extends WeekGroup>({
  days,
  today,
  showCoaches,
  dayHref,
  groupHref,
  personalizedHref,
  personalizedName,
}: AgendaWeekProps<G>) {
  const names = (entries: ReadonlyArray<GroupEntry<G>>, withState: boolean): ReactNode =>
    entries.map((entry) => (
      <GroupName key={`${entry.group.id}-${entry.state}`} entry={entry} withState={withState} href={groupHref?.(entry)} />
    ));
  const groups = (all: ReadonlyArray<GroupEntry<G>>) => {
    const isCancelled = isAllCancelled(all);
    return (
      <>
        {isCancelled ? <StateText state="cancelled" /> : null}
        {showCoaches
          ? entriesByCoach(all).map(({ coachId, coachName, entries }) => (
              <div key={coachId}>
                <span className="block font-semibold">{coachName}</span>
                {names(entries, !isCancelled)}
              </div>
            ))
          : names(all, !isCancelled)}
      </>
    );
  };

  return (
    <section aria-label={WEEK_TITLE} className={cn(sectionCard, "hidden grid-cols-7 gap-3 px-6 xl:grid")}>
      {days.map((day) => (
        <div key={day.date} className="flex min-w-0 flex-col gap-2">
          <DayHeading date={day.date} today={today} href={dayHref?.(day)} />
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {day.exceptions.map((item) => (
              <ExceptionCard key={item.id} item={item} />
            ))}
            {day.blocks.map((block) => (
              <li key={block.key} className={block.kind === "group" ? groupCard : personalizedCard}>
                <span className="font-bold">{timeRange(block)}</span>
                {block.kind === "personalized" ? (
                  <>
                    <span className={shellCyanText}>{block.classes.length === 1 ? "Personalizada" : "Personalizadas"}</span>
                    {block.classes.map((item) => (
                      <Link key={item.id} href={personalizedHref(item.id)} className={cardLink}>
                        <span className="block">{personalizedName(item)}</span>
                        {showCoaches ? <span className="block">{withCoach(item)}</span> : null}
                      </Link>
                    ))}
                  </>
                ) : (
                  groups(block.entries)
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
