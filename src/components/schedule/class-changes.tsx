import { cn } from "cn";
import Link from "next/link";

import { listDivider, rowMeta, rowName, sectionCard } from "@/components/admin/athletes/styles";
import { badgeTones } from "@/components/payments/styles";
import { rowLink } from "@/components/personalized/styles";
import { longDay } from "@/lib/attendance/dates";
import { timeRange } from "@/lib/groups/blocks";
import { type GroupClassChange, makeupLabel } from "@/lib/hours/hours";
import { type PersonalizedClass, whenLabel } from "@/lib/personalized/classes";
import { ATHLETE_PERSONALIZED } from "@/lib/personalized/paths";

/*
 * Classes that will not happen, why and what comes instead (L75), for athletes and coaches.
 * Until there are push messages this is where they learn of it, so it goes before the rest.
 * No artboard: the rows and chips of the other lists.
 */

export const CHANGES_TITLE = "Cambios en tus clases";

function GroupChange({ change }: { change: GroupClassChange }) {
  return (
    <li className={cn("flex items-center justify-between gap-4 py-4", listDivider)}>
      <div className="flex min-w-0 flex-col gap-1">
        <p className={rowName}>{`${longDay(change.date)} · ${timeRange(change)}`}</p>
        <p className={rowMeta}>{`${change.groupName} · ${change.reason}`}</p>
        <p className={cn(rowMeta, "text-foreground")}>{makeupLabel(change)}</p>
      </div>
      <span className={badgeTones.danger}>Cancelada</span>
    </li>
  );
}

function PersonalizedChange({ item, today }: { item: PersonalizedClass; today: string }) {
  return (
    <li className={listDivider}>
      <Link href={ATHLETE_PERSONALIZED.detail(item.id)} className={rowLink}>
        <span className="flex min-w-0 flex-col gap-1">
          <span className={rowName}>{whenLabel(item, today)}</span>
          <span className={rowMeta}>
            {["Clase personalizada", item.cancelReason].filter(Boolean).join(" · ")}
          </span>
          <span className={cn(rowMeta, "text-foreground")}>Recuperaste la clase para agendarla de nuevo</span>
        </span>
        <span className={badgeTones.danger}>Cancelada</span>
      </Link>
    </li>
  );
}

export function ClassChanges({
  changes,
  cancelled = [],
  today,
}: {
  changes: readonly GroupClassChange[];
  /** Personalized classes the academy cancelled; only the athlete has them. */
  cancelled?: readonly PersonalizedClass[];
  /** "YYYY-MM-DD" in Bogotá. */
  today: string;
}) {
  if (changes.length + cancelled.length === 0) return null;
  return (
    <section className={cn(sectionCard, "flex flex-col gap-2")} aria-labelledby="cambios">
      <h2 id="cambios" className="m-0 text-lg leading-[1.3] font-bold">
        {CHANGES_TITLE}
      </h2>
      <ul className="m-0 list-none p-0">
        {cancelled.map((item) => (
          <PersonalizedChange key={item.id} item={item} today={today} />
        ))}
        {changes.map((change) => (
          <GroupChange key={change.id} change={change} />
        ))}
      </ul>
    </section>
  );
}
