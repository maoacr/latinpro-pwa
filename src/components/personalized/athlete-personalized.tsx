import { cn } from "cn";
import Link from "@/components/navigation/app-link";

import { note, pageSubtitle, primaryButton, secondaryButton, sectionCard } from "@/components/admin/athletes/styles";
import { cardText, cardValue } from "@/components/home/styles";
import { type PersonalizedClass, type PersonalizedSummary, classCount, splitClasses } from "@/lib/personalized/classes";
import { ATHLETE_PERSONALIZED } from "@/lib/personalized/paths";
import { MY_PLAN_PATH } from "@/lib/plans/paths";

import { ClassSection } from "./class-list";
import { MonthSummary } from "./month-summary";

/*
 * "Deportista · movil|tablet|escritorio · creditos": first what she still has to book and the way to
 * the calendar, then her month and her classes (ADR-0038, L109).
 */

export const ATHLETE_SUBTITLE = "Tus clases personalizadas de este mes.";
export const NOTHING_TO_BOOK =
  "Cuando la academia confirme un pago con clases personalizadas, las agendas aquí: escoges el día y la hora, y la academia te asigna el entrenador.";

/** What she paid and what is left: the first thing to do here. */
function ToBookCard({ purchased, bookable }: PersonalizedSummary) {
  const paid = purchased > 0 ? `Pagaste ${classCount(purchased)} este mes. ` : "";
  return (
    <section className={cn(sectionCard, "flex flex-col gap-3")} aria-labelledby="por-agendar">
      <div className="flex flex-col gap-2">
        <h2 id="por-agendar" className={cardValue}>
          {`Te ${bookable === 1 ? "falta" : "faltan"} ${classCount(bookable)} por agendar`}
        </h2>
        <p className={cardText}>{`${paid}Escoge el día y la hora en el calendario de la academia; ella te asigna el entrenador.`}</p>
      </div>
      <Link href={ATHLETE_PERSONALIZED.book} className={cn(primaryButton, "w-full md:w-fit")}>
        Agendar clase
      </Link>
    </section>
  );
}

export function AthletePersonalized({
  summary,
  classes,
  noticeHours,
  today,
}: {
  summary: PersonalizedSummary;
  classes: readonly PersonalizedClass[];
  noticeHours: number;
  today: string;
}) {
  const { upcoming, past } = splitClasses(classes, today);
  const canBook = summary.bookable > 0;
  const hasAny = summary.purchased + summary.carriedIn > 0 || classes.length > 0;
  return (
    <div className="flex flex-col gap-section">
      <p className={cn(pageSubtitle, "mt-0")}>{ATHLETE_SUBTITLE}</p>
      {canBook ? <ToBookCard {...summary} /> : null}
      <MonthSummary summary={summary} />
      <p role="note" className={cn(note, "m-0")}>
        {canBook || upcoming.length
          ? `Puedes agendar, mover o cancelar hasta ${noticeHours} horas antes de la clase.`
          : NOTHING_TO_BOOK}
      </p>
      {canBook || hasAny ? null : (
        <div className="flex">
          <Link href={MY_PLAN_PATH} className={cn(secondaryButton, "w-full md:w-auto")}>
            Ver mi plan
          </Link>
        </div>
      )}
      <ClassSection id="proximas" title="Próximas" classes={upcoming} reader="athlete" today={today} hrefFor={ATHLETE_PERSONALIZED.detail} />
      <ClassSection
        id="anteriores"
        title="Anteriores y canceladas"
        classes={past}
        reader="athlete"
        today={today}
        hrefFor={ATHLETE_PERSONALIZED.detail}
      />
    </div>
  );
}
