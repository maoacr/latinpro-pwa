import { cn } from "cn";
import Link from "next/link";

import { listDivider, note, primaryButton, rowMeta, rowName, secondaryButton, sectionCard } from "@/components/admin/athletes/styles";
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
import { MarkClass } from "./mark-class";
import { stateBadge } from "./styles";

/*
 * "Deportista · … · detalle" for one personalized class, shared by the three roles: the day,
 * who takes it and who teaches it, what happened to it, and what whoever reads it can still
 * do (ADR-0038). No rooms (ADR-0036).
 */

export const lateChangeText = (noticeHours: number) =>
  `Los cambios se hacen mínimo ${count(noticeHours, "hora", "horas")} antes. Si necesitas algo,`;

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <li className={cn("flex flex-col gap-1 py-4 first:pt-0 last:pb-0", listDivider)}>
      <p className={rowMeta}>{label}</p>
      {children}
    </li>
  );
}

const DETAIL = cn(rowName, "break-words");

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
          <Row label="Día y hora">
            <p className={DETAIL}>{whenLabel(item, today)}</p>
            {moved ? <p className={rowMeta}>{moved}</p> : null}
          </Row>
          {reader === "athlete" ? null : (
            <Row label="Deportista">
              <p className={DETAIL}>{item.athleteName}</p>
            </Row>
          )}
          {reader === "coach" ? null : (
            <Row label="Entrenador">
              <p className={DETAIL}>{item.coachName}</p>
            </Row>
          )}
          {item.status === "cancelled" ? (
            <Row label="Por qué se canceló">
              <p className={DETAIL}>{reader === "athlete" && item.cancelledByAthlete ? "La cancelaste tú." : cancelText(item)}</p>
            </Row>
          ) : null}
          {markAction ? (
            <Row label="Asistencia">
              <MarkClass item={item} action={markAction} />
            </Row>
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
