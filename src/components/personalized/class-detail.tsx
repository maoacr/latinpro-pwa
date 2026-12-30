import { cn } from "cn";
import Link from "next/link";

import { note, primaryButton, rowMeta, secondaryButton, sectionCard } from "@/components/admin/athletes/styles";
import { shellCyanText, shellFocus } from "@/components/app-shell/shell-styles";
import {
  type CancelAction,
  type MarkAction,
  type PersonalizedClass,
  cancelText,
  classState,
  count,
  movedLabel,
  whenLabel,
} from "@/lib/personalized/classes";
import { whatsappUrl } from "@/lib/site";

import { CancelClass } from "./cancel-class";
import type { Reader } from "./class-list";
import { DetailRow, detailValue } from "./detail-row";
import { MarkClass } from "./mark-class";
import { stateBadge } from "./styles";

/*
 * "Deportista · … · detalle" for one personalized class, shared by the three roles: the day,
 * who takes it and who teaches it, what happened to it, and what whoever reads it can still
 * do (ADR-0038). No rooms (ADR-0036).
 */

export const lateChangeText = (noticeHours: number) =>
  `Los cambios se hacen mínimo ${count(noticeHours, "hora", "horas")} antes. Si necesitas algo,`;

export type ClassDetailProps = {
  item: PersonalizedClass;
  reader: Reader;
  /** "YYYY-MM-DD" in Bogotá. */
  today: string;
  /** Hours of notice of her changes; a coach changes nothing. */
  noticeHours?: number;
  backHref: string;
  moveHref?: string;
  cancelAction?: CancelAction;
  /** Only when it can be marked today. */
  markAction?: MarkAction;
};

export function ClassDetail({ item, reader, today, noticeHours = 0, backHref, moveHref, cancelAction, markAction }: ClassDetailProps) {
  const state = classState(item, today);
  const moved = movedLabel(item.movedFrom);
  const isLate = reader === "athlete" && item.status === "scheduled" && item.attendance === null && !item.canChange && item.date >= today;
  return (
    <div className="flex flex-col gap-6">
      <section className={cn(sectionCard, "flex flex-col gap-6")} aria-label="Clase personalizada">
        <div className="flex">
          <span className={stateBadge(state.tone)}>{state.label}</span>
        </div>
        <ul className="m-0 list-none p-0">
          <DetailRow label="Día y hora">
            <p className={detailValue}>{whenLabel(item, today)}</p>
            {moved ? <p className={rowMeta}>{moved}</p> : null}
          </DetailRow>
          {reader === "athlete" ? null : (
            <DetailRow label="Deportista">
              <p className={detailValue}>{item.athleteName}</p>
            </DetailRow>
          )}
          {reader === "coach" ? null : (
            <DetailRow label="Entrenador">
              <p className={detailValue}>{item.coachName}</p>
            </DetailRow>
          )}
          {item.status === "cancelled" ? (
            <DetailRow label="Por qué se canceló">
              <p className={detailValue}>{reader === "athlete" && item.cancelledByAthlete ? "La cancelaste tú." : cancelText(item)}</p>
            </DetailRow>
          ) : null}
          {markAction ? (
            <DetailRow label="Asistencia">
              <MarkClass item={item} action={markAction} />
            </DetailRow>
          ) : null}
        </ul>
      </section>
      {isLate ? (
        <p role="note" className={cn(note, "m-0")}>
          {lateChangeText(noticeHours)}{" "}
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={cn("rounded-lg underline underline-offset-4", shellCyanText, shellFocus)}
          >
            escríbenos por WhatsApp
          </a>
          .
        </p>
      ) : null}
      <div className="flex flex-col gap-4 md:flex-row">
        {item.canChange && moveHref ? (
          <Link href={moveHref} className={cn(primaryButton, "w-full md:w-auto")}>
            Mover clase
          </Link>
        ) : null}
        {item.canChange && cancelAction ? (
          <CancelClass item={item} byAdmin={reader === "admin"} noticeHours={noticeHours} action={cancelAction} />
        ) : null}
        <Link href={backHref} className={cn(secondaryButton, "w-full md:w-auto")}>
          Volver
        </Link>
      </div>
    </div>
  );
}
