import { cn } from "cn";
import Link from "@/components/navigation/app-link";

import { listDivider, rowMeta, rowName, sectionCard } from "@/components/admin/athletes/styles";
import { type PersonalizedClass, adminClassState, classState, whenLabel, withCoach } from "@/lib/personalized/classes";

import { rowLink, stateBadge } from "./styles";

/*
 * Rows of personalized classes ("Admin · … · ficha": name or time, details and the state
 * chip), each one leading to its detail. Who reads it already knows one of the names: the
 * athlete sees her coach, the coach her athlete, and the admin both.
 */

export type Reader = "admin" | "coach" | "athlete";
/** "profile": an admin inside the profile of the athlete, whose name is already on the screen. */
type ListReader = Reader | "profile";

function rowText(item: PersonalizedClass, reader: ListReader, today: string): { name: string; meta: string } {
  const when = whenLabel(item, today);
  if (reader === "athlete" || reader === "profile") return { name: when, meta: withCoach(item) };
  if (reader === "coach") return { name: item.athleteName, meta: when };
  return { name: item.athleteName, meta: item.coachName ? `${when} · con ${item.coachName}` : when };
}

export function ClassRows({
  classes,
  reader,
  today,
  hrefFor,
}: {
  classes: readonly PersonalizedClass[];
  reader: ListReader;
  today: string;
  hrefFor: (id: string) => string;
}) {
  return (
    <ul className="m-0 list-none p-0">
      {classes.map((item) => {
        const { name, meta } = rowText(item, reader, today);
        const state = reader === "admin" || reader === "profile" ? adminClassState(item, today) : classState(item, today);
        return (
          <li key={item.id} className={listDivider}>
            <Link href={hrefFor(item.id)} className={rowLink}>
              <span className="flex min-w-0 flex-col gap-1">
                <span className={rowName}>{name}</span>
                <span className={rowMeta}>{meta}</span>
              </span>
              <span className={stateBadge(state.tone)}>{state.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** A titled card of classes; `empty` replaces the rows, and without it an empty card is not shown. */
export function ClassSection({
  id,
  title,
  lead,
  empty,
  ...rows
}: { id: string; title: string; lead?: string; empty?: string } & React.ComponentProps<typeof ClassRows>) {
  if (rows.classes.length === 0 && !empty) return null;
  return (
    <section className={cn(sectionCard, "flex flex-col gap-2")} aria-labelledby={id}>
      <h2 id={id} className="m-0 text-lg leading-[1.3] font-bold">
        {title}
      </h2>
      {lead ? <p className={rowMeta}>{lead}</p> : null}
      {rows.classes.length ? <ClassRows {...rows} /> : <p className={cn(rowMeta, "mt-2")}>{empty}</p>}
    </section>
  );
}
