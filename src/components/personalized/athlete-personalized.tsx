import { cn } from "cn";
import Link from "@/components/navigation/app-link";

import { note, pageSubtitle, primaryButton, secondaryButton } from "@/components/admin/athletes/styles";
import { type PersonalizedClass, type PersonalizedSummary, splitClasses } from "@/lib/personalized/classes";
import { ATHLETE_PERSONALIZED } from "@/lib/personalized/paths";
import { MY_PLAN_PATH } from "@/lib/plans/paths";

import { ClassSection } from "./class-list";
import { MonthSummary } from "./month-summary";

/*
 * "Deportista · movil|tablet|escritorio · creditos": her classes of the month and, instead of
 * waiting for the academy, the button to book them herself (ADR-0038).
 */

export const ATHLETE_SUBTITLE = "Tus clases personalizadas de este mes.";
export const NOTHING_TO_BOOK =
  "Cuando la academia confirme un pago con clases personalizadas, las agendas aquí: eliges el entrenador y la hora.";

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
    <div className="flex flex-col gap-6">
      <p className={cn(pageSubtitle, "mt-0")}>{ATHLETE_SUBTITLE}</p>
      <MonthSummary summary={summary} />
      <p role="note" className={cn(note, "m-0")}>
        {canBook || upcoming.length
          ? `Puedes agendar, mover o cancelar hasta ${noticeHours} horas antes de la clase.`
          : NOTHING_TO_BOOK}
      </p>
      <div className="flex flex-col gap-4 md:flex-row">
        {canBook ? (
          <Link href={ATHLETE_PERSONALIZED.book} className={cn(primaryButton, "w-full md:w-auto")}>
            Agendar clase
          </Link>
        ) : hasAny ? null : (
          <Link href={MY_PLAN_PATH} className={cn(secondaryButton, "w-full md:w-auto")}>
            Ver mi plan
          </Link>
        )}
      </div>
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
