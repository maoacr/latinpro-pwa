import { cn } from "cn";
import Link from "@/components/navigation/app-link";

import { note, primaryButton, rowMeta, secondaryButton, sectionCard } from "@/components/admin/athletes/styles";
import { shellCyanText, shellFocus } from "@/components/app-shell/shell-styles";
import type { ClassCoach } from "@/lib/personalized/calendar";
import {
  type AssignCoachAction,
  type CancelAction,
  type MarkAction,
  type PersonalizedClass,
  NO_COACH,
  adminClassState,
  cancelText,
  classState,
  count,
  movedLabel,
  whenLabel,
} from "@/lib/personalized/classes";
import { whatsappUrl } from "@/lib/site";

import { AssignCoach } from "./assign-coach";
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

export const COACH_COMING = "La academia te lo asigna y te avisa.";

export type ClassDetailProps = {
  item: PersonalizedClass;
  reader: Reader;
  /** "YYYY-MM-DD" in Bogotá. */
  today: string;
  backHref: string;
  moveHref?: string;
  cancelAction?: CancelAction;
  /** Only when it can be marked today. */
  markAction?: MarkAction;
  /** Who can give it, for the admin who assigns her (L109). */
  coaches?: readonly ClassCoach[];
  assignAction?: AssignCoachAction;
};

export function ClassDetail({ item, reader, today, backHref, moveHref, cancelAction, markAction, coaches, assignAction }: ClassDetailProps) {
  const state = reader === "admin" ? adminClassState(item, today) : classState(item, today);
  const moved = movedLabel(item.movedFrom);
  const isLate = reader === "athlete" && item.status === "scheduled" && item.attendance === null && !item.canChange && item.date >= today;
  return (
    <div className="flex flex-col gap-section">
      <section className={cn(sectionCard, "flex flex-col gap-4")} aria-label="Clase personalizada">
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
              <p className={detailValue}>{item.coachName ?? NO_COACH}</p>
              {reader === "athlete" && item.coachId === null && item.status === "scheduled" && item.date >= today ? (
                <p className={rowMeta}>{COACH_COMING}</p>
              ) : null}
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
      {coaches && assignAction ? (
        <AssignCoach item={item} coaches={coaches} action={assignAction} />
      ) : null}
      {isLate ? (
        <p role="note" className={cn(note, "m-0")}>
          {lateChangeText(item.noticeHours)}{" "}
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={cn("rounded-inner underline underline-offset-4", shellCyanText, shellFocus)}
          >
            escríbenos por WhatsApp
          </a>
          .
        </p>
      ) : null}
      <div className="flex flex-col gap-3 md:flex-row">
        {item.canChange && moveHref ? (
          <Link href={moveHref} className={cn(assignAction ? secondaryButton : primaryButton, "w-full md:w-auto")}>
            Mover clase
          </Link>
        ) : null}
        {item.canChange && cancelAction ? (
          <CancelClass item={item} byAdmin={reader === "admin"} action={cancelAction} />
        ) : null}
        <Link href={backHref} className={cn(secondaryButton, "w-full md:w-auto")}>
          Volver
        </Link>
      </div>
    </div>
  );
}
