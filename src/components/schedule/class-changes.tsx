import { cn } from "cn";
import Link from "@/components/navigation/app-link";

import { listDivider, rowMeta, rowName, sectionCard } from "@/components/admin/athletes/styles";
import { badgeTones } from "@/components/payments/styles";
import { rowLink } from "@/components/personalized/styles";
import { longDay } from "@/lib/attendance/dates";
import { timeRange } from "@/lib/groups/blocks";
import { type GroupClassChange, makeupLabel } from "@/lib/hours/hours";
import { type PersonalizedClass, cancelText, whenLabel } from "@/lib/personalized/classes";
import { ATHLETE_PERSONALIZED, coachClassPath } from "@/lib/personalized/paths";

/*
 * Classes that will not happen, why and what comes instead (L75), for athletes and coaches.
 * The notice of the phone brings them here (ADR-0039), so it goes before the rest.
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

type Reader = "athlete" | "coach";

/** The athlete got her class back; the coach reads whose it was and who cancelled it. */
const personalizedText = {
  athlete: (item: PersonalizedClass) => ({
    href: ATHLETE_PERSONALIZED.detail(item.id),
    about: ["Clase personalizada", item.cancelReason].filter(Boolean).join(" · "),
    outcome: "Recuperaste la clase para agendarla de nuevo",
  }),
  coach: (item: PersonalizedClass) => ({
    href: coachClassPath(item.id),
    about: `Clase personalizada con ${item.athleteName}`,
    outcome: cancelText(item),
  }),
} satisfies Record<Reader, (item: PersonalizedClass) => { href: string; about: string; outcome: string }>;

function PersonalizedChange({ item, reader, today }: { item: PersonalizedClass; reader: Reader; today: string }) {
  const { href, about, outcome } = personalizedText[reader](item);
  return (
    <li className={listDivider}>
      <Link href={href} className={rowLink}>
        <span className="flex min-w-0 flex-col gap-1">
          <span className={rowName}>{whenLabel(item, today)}</span>
          <span className={rowMeta}>{about}</span>
          <span className={cn(rowMeta, "text-foreground")}>{outcome}</span>
        </span>
        <span className={badgeTones.danger}>Cancelada</span>
      </Link>
    </li>
  );
}

export function ClassChanges({
  changes,
  cancelled = [],
  reader = "athlete",
  today,
}: {
  changes: readonly GroupClassChange[];
  /** Personalized classes someone else cancelled (ADR-0038). */
  cancelled?: readonly PersonalizedClass[];
  reader?: Reader;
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
          <PersonalizedChange key={item.id} item={item} reader={reader} today={today} />
        ))}
        {changes.map((change) => (
          <GroupChange key={change.id} change={change} />
        ))}
      </ul>
    </section>
  );
}
