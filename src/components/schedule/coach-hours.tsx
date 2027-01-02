import { cn } from "cn";
import Link from "@/components/navigation/app-link";
import { useId } from "react";

import {
  listDivider,
  note,
  pageSubtitle,
  pageTitle,
  rowMeta,
  rowName,
  secondaryButton,
  sectionCard,
} from "@/components/admin/athletes/styles";
import { Icon } from "@/components/app-shell/icons";
import { AGENDA_PATH } from "@/lib/groups/schema";
import {
  type CoachWeek,
  type CoachWeekSource,
  type HoursException,
  type HoursExceptionKind,
  datesLabel,
  exceptionHours,
} from "@/lib/hours/hours";

import { UsualWeek } from "./usual-week";

/*
 * When a coach takes personalized classes (ADR-0038): in the hours of the academy, unless the
 * admin gave her some of her own (L81); her special dates, and the closures of the academy,
 * which take hours from everybody. She only reads them. No artboard: the rows and cards of the other coach screens.
 */

export const COACH_HOURS_SUBTITLE: Record<CoachWeekSource, string> = {
  academy: "Das clases personalizadas en todo el horario de la academia.",
  own: "Cuándo das clases personalizadas. Las define la academia.",
  none: "Cuándo das clases personalizadas. Las define la academia.",
};
export const COACH_HOURS_NOTE =
  "Solo cuentan las horas en que la academia abre, y las clases de tus grupos se descuentan solas. Si algo no está bien, avísale a la academia.";
export const NO_HOURS_TITLE = "No das clases personalizadas";
export const NO_HOURS_TEXT = "Así lo definió la academia, y por eso las deportistas no pueden agendar contigo. Si no está bien, avísale.";

const MINE: Record<HoursExceptionKind, string> = { closed: "No das clases", open: "Das clases en horas extra" };
const ACADEMY: Record<HoursExceptionKind, string> = { closed: "La academia cierra", open: "La academia abre horas extra" };

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <section className={cn(sectionCard, "flex flex-col gap-2")} aria-labelledby={id}>
      <h2 id={id} className="m-0 text-lg leading-[1.3] font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Dates({ items, kinds }: { items: readonly HoursException[]; kinds: Record<HoursExceptionKind, string> }) {
  return (
    <ul className="m-0 list-none p-0">
      {items.map((item) => (
        <li key={item.id} className={cn("flex flex-col gap-1 py-4", listDivider)}>
          <span className={rowName}>{datesLabel(item)}</span>
          <span className={rowMeta}>{[kinds[item.kind], exceptionHours(item), item.reason].filter(Boolean).join(" · ")}</span>
        </li>
      ))}
    </ul>
  );
}

function NoHours() {
  return (
    <section className={sectionCard} aria-labelledby="sin-horas">
      <div className="flex flex-col items-center gap-4 p-6 text-center">
        <Icon name="clock" className="size-10 text-muted-foreground" />
        <div>
          <h2 id="sin-horas" className={cn(pageTitle, "md:text-[1.75rem]")}>
            {NO_HOURS_TITLE}
          </h2>
          <p className={pageSubtitle}>{NO_HOURS_TEXT}</p>
        </div>
      </div>
    </section>
  );
}

export function CoachHours({
  week: { source, hours },
  exceptions,
  academy,
}: {
  week: CoachWeek;
  /** Her own dates, from today on. */
  exceptions: readonly HoursException[];
  /** The ones of the academy, from today on. */
  academy: readonly HoursException[];
}) {
  return (
    <div className="flex flex-col gap-6">
      <p className={cn(pageSubtitle, "mt-0")}>{COACH_HOURS_SUBTITLE[source]}</p>
      {source === "none" ? (
        <NoHours />
      ) : (
        <>
          <Section title="Semana habitual">
            <UsualWeek hours={hours} closedLabel={MINE.closed} />
          </Section>
          <Section title="Fechas especiales">
            {exceptions.length ? (
              <Dates items={exceptions} kinds={MINE} />
            ) : (
              <p className={cn(rowMeta, "mt-2")}>No tienes fechas especiales.</p>
            )}
          </Section>
        </>
      )}
      {academy.length ? (
        <Section title="Fechas de la academia">
          <Dates items={academy} kinds={ACADEMY} />
        </Section>
      ) : null}
      {source === "none" ? null : (
        <p role="note" className={cn(note, "m-0")}>
          {COACH_HOURS_NOTE}
        </p>
      )}
      <div className="flex">
        <Link href={AGENDA_PATH} className={cn(secondaryButton, "w-full md:w-auto")}>
          Volver a la agenda
        </Link>
      </div>
    </div>
  );
}
