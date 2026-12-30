import { UUID } from "@/lib/athletes/schema";
import { type ClassRef, classKey } from "@/lib/attendance/classes";
import { isDate } from "@/lib/attendance/dates";
import { DAY_PARAM, parseDay } from "@/lib/groups/schema";
import type { Weekday } from "@/lib/groups/week";

import type { AgendaDay } from "./agenda";
import { GROUP_CLASSES_PATH, MY_CLASSES_PATH } from "./paths";
import { WEEK_PARAM, defaultDay, parseWeek, single, weekHref } from "./week";

/*
 * What "Mis clases" shows (brief §4.2), kept in the address: "Lista" or "Semana", which kind
 * of classes and, in "Semana", which week and day. The detail of a class carries it too, to
 * come back to the same place.
 */

export const CLASS_FILTERS = [
  { value: "todas", label: "Todas" },
  { value: "grupales", label: "Grupales" },
  { value: "personalizadas", label: "Personalizadas" },
] as const;
export type ClassFilter = (typeof CLASS_FILTERS)[number]["value"];

const VIEW_PARAM = "vista";
const WEEK_VIEW = "semana";
const FILTER_PARAM = "ver";

export type MyClassesView = {
  isWeek: boolean;
  filter: ClassFilter;
  /** Of the week it shows; "Lista" is always this week. */
  monday: string;
  day: Weekday;
  /** "YYYY-MM-DD" in Bogotá. */
  today: string;
};

type Params = Record<string, string | string[] | undefined>;

export function parseMyClasses(params: Params, today: string): MyClassesView {
  const isWeek = single(params[VIEW_PARAM]) === WEEK_VIEW;
  const filter = CLASS_FILTERS.find(({ value }) => value === single(params[FILTER_PARAM]))?.value ?? "todas";
  const monday = parseWeek(isWeek ? params[WEEK_PARAM] : undefined, today);
  return { isWeek, filter, monday, day: parseDay(params[DAY_PARAM], defaultDay(monday, today)), today };
}

/** The part of the address that is neither the week nor the day. */
export const viewParams = ({ isWeek, filter }: Pick<MyClassesView, "isWeek" | "filter">) => ({
  [VIEW_PARAM]: isWeek ? WEEK_VIEW : undefined,
  [FILTER_PARAM]: filter === "todas" ? undefined : filter,
});

const hrefOf = (path: string, view: MyClassesView) =>
  weekHref(path, { ...view, params: viewParams(view) }, view.isWeek ? view.day : undefined);

export const myClassesHref = (view: MyClassesView) => hrefOf(MY_CLASSES_PATH, view);

/** The detail of a class, that goes back to `view`. */
export const groupClassHref = (ref: ClassRef, view: MyClassesView) => hrefOf(`${GROUP_CLASSES_PATH}/${classKey(ref)}`, view);

/** The class of an address; null when it is not one. */
export function parseClassKey(key: string): ClassRef | null {
  const match = /^([^_]+)_(\d{4}-\d{2}-\d{2})_(\d{2})(\d{2})$/.exec(key);
  if (!match || !UUID.test(match[1]) || !isDate(match[2])) return null;
  return { groupId: match[1], date: match[2], startsAt: `${match[3]}:${match[4]}` };
}

export function filterDays<G>(days: ReadonlyArray<AgendaDay<G>>, filter: ClassFilter): AgendaDay<G>[] {
  const kind = filter === "grupales" ? "group" : "personalized";
  return days.map((day) => (filter === "todas" ? day : { ...day, blocks: day.blocks.filter((block) => block.kind === kind) }));
}
