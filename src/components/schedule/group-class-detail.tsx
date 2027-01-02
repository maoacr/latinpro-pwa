import { cn } from "cn";
import Link from "@/components/navigation/app-link";

import { note, pageSubtitle, rowMeta, secondaryButton, sectionCard } from "@/components/admin/athletes/styles";
import { badgeTones } from "@/components/payments/styles";
import { DetailRow, detailValue } from "@/components/personalized/detail-row";
import type { Group } from "@/lib/groups/groups";
import { makeupLabel } from "@/lib/hours/hours";
import { whenLabel } from "@/lib/personalized/classes";
import { type GroupEntry, entryNotes } from "@/lib/schedule/agenda";
import { groupLevelLabel } from "@/lib/training/scope";

import { StateBadge } from "./state-badge";

/*
 * "Deportista · movil|tablet|escritorio · clase detalle" for a class of a group: what she
 * trains, when and with whom, and what changed on that date (ADR-0038). The page title comes
 * from the shell, so the name of the group goes in the card. No rooms (ADR-0036).
 */

export const DETAIL_SUBTITLE = "Detalle de tu clase.";
export const ARRIVE_EARLY = "Llega 10 minutos antes para el registro de asistencia.";

export function GroupClassDetail({
  entry,
  coachName,
  today,
  backHref,
}: {
  entry: GroupEntry<Group>;
  coachName: string | null;
  /** "YYYY-MM-DD" in Bogotá. */
  today: string;
  backHref: string;
}) {
  const { group, state, reason, change, date } = entry;
  const levels = groupLevelLabel(group);
  const isCancelled = state === "cancelled";
  return (
    <div className="flex flex-col gap-6">
      <p className={cn(pageSubtitle, "mt-0")}>{DETAIL_SUBTITLE}</p>
      <section className={cn(sectionCard, "flex flex-col gap-6")} aria-labelledby="clase">
        <h2 id="clase" className="m-0 text-lg leading-[1.3] font-bold">
          {group.name}
        </h2>
        <div className="-mt-2 flex flex-wrap gap-2">
          <StateBadge state={state} />
          <span className={badgeTones.info}>{group.discipline}</span>
          {levels ? <span className={badgeTones.neutral}>{levels}</span> : null}
        </div>
        <ul className="m-0 list-none p-0">
          <DetailRow label="Día y hora">
            <p className={detailValue}>{whenLabel(entry, today)}</p>
            {state === "makeup" ? entryNotes(entry).map((line) => <p key={line} className={rowMeta}>{line}</p>) : null}
          </DetailRow>
          {coachName ? (
            <DetailRow label="Entrenador">
              <p className={detailValue}>{coachName}</p>
            </DetailRow>
          ) : null}
          {isCancelled && reason ? (
            <DetailRow label="Por qué se canceló">
              <p className={detailValue}>{reason}</p>
            </DetailRow>
          ) : null}
          {isCancelled && change ? (
            <DetailRow label="Reposición">
              <p className={detailValue}>{makeupLabel(change)}</p>
            </DetailRow>
          ) : null}
        </ul>
      </section>
      {isCancelled || date < today ? null : (
        <p role="note" className={cn(note, "m-0")}>
          {ARRIVE_EARLY}
        </p>
      )}
      <div className="flex">
        <Link href={backHref} className={cn(secondaryButton, "w-full md:w-auto")}>
          Volver a mis clases
        </Link>
      </div>
    </div>
  );
}
