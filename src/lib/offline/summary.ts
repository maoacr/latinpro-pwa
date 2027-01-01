import { addDays, mondayOf } from "@/lib/attendance/dates";
import type { AppRole } from "@/lib/auth/roles";
import type { Group } from "@/lib/groups/groups";
import type { PersonalizedClass } from "@/lib/personalized/classes";
import { type AgendaDay, type AgendaSource, type GroupClassState, type GroupEntry, weekAgenda } from "@/lib/schedule/agenda";

/*
 * What a device keeps to read without signal (ADR-0027), the same for the three roles: the
 * classes of this week and the next. Most athletes are minors and a phone gets lost, so this
 * is the whole list of what leaves the server: hours, names and the state of each class.
 * Never the reason somebody wrote for a change, which may tell about her health, nor money,
 * documents, contacts or health data.
 */

export type KeptClass = {
  /** "YYYY-MM-DD" and "HH:MM", local (Bogotá). */
  date: string;
  startsAt: string;
  endsAt: string;
  title: string;
  detail: string | null;
  state: GroupClassState;
};

/** Two weeks from the Monday of this one. */
const DAYS = 14;

/** Last day a copy made today tells about. */
export const lastKeptDay = (today: string) => addDays(mondayOf(today), DAYS - 1);

const joined = (...parts: ReadonlyArray<string | null>) => parts.filter(Boolean).join(" · ") || null;

function groupClass({ group, date, startsAt, endsAt, state }: GroupEntry<Group>, role: AppRole): KeptClass {
  const discipline = group.discipline === group.name ? null : group.discipline;
  const detail = joined(discipline, role === "admin" ? group.coachName : null);
  return { date, startsAt, endsAt, title: group.name, detail, state };
}

function personalizedClass(item: PersonalizedClass, role: AppRole): KeptClass {
  const { date, startsAt, endsAt, athleteName, coachName } = item;
  const words: Record<AppRole, Pick<KeptClass, "title" | "detail">> = {
    athlete: { title: "Clase personalizada", detail: `Con ${coachName}` },
    coach: { title: athleteName, detail: "Clase personalizada" },
    admin: { title: athleteName, detail: `Clase personalizada con ${coachName}` },
  };
  return { date, startsAt, endsAt, ...words[role], state: "usual" };
}

const classesOf = ({ blocks }: AgendaDay<Group>, role: AppRole): KeptClass[] =>
  blocks.flatMap((block) =>
    block.kind === "group"
      ? block.entries.map((entry) => groupClass(entry, role))
      : block.classes.map((item) => personalizedClass(item, role)),
  );

/** The classes from today to the end of next week, in order. */
export function keptClasses(source: AgendaSource<Group>, role: AppRole, today: string): KeptClass[] {
  const monday = mondayOf(today);
  return [monday, addDays(monday, 7)]
    .flatMap((start) => weekAgenda(source, { monday: start, today }))
    .filter(({ date }) => date >= today)
    .flatMap((day) => classesOf(day, role));
}

/** What is left of a copy at `moment` ("YYYY-MM-DD HH:MM"), by day. */
export function comingDays(classes: readonly KeptClass[], moment: string): Array<{ date: string; classes: KeptClass[] }> {
  const days = new Map<string, KeptClass[]>();
  for (const item of classes) {
    if (`${item.date} ${item.endsAt}` <= moment) continue;
    days.set(item.date, [...(days.get(item.date) ?? []), item]);
  }
  return [...days].map(([date, items]) => ({ date, classes: items }));
}
