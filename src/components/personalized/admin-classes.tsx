import { cn } from "cn";
import Link from "@/components/navigation/app-link";

import {
  adminFocus,
  listDivider,
  pageSubtitle,
  primaryButton,
  rowMeta,
  rowName,
  sectionCard,
} from "@/components/admin/athletes/styles";
import { SegmentedLinks } from "@/components/admin/segmented-links";
import { shellCyanText } from "@/components/app-shell/shell-styles";
import { type AthleteWithCredits, type PersonalizedClass, classCount, needsCoach, splitClasses } from "@/lib/personalized/classes";
import { ADMIN_PERSONALIZED, bookForHref } from "@/lib/personalized/paths";

import { ClassSection } from "./class-list";

/*
 * "Admin · movil|tablet|escritorio · personalizados". The artboard lists plans with a fixed
 * price; the plans live in "Mi plan" since ADR-0013, so this screen shows the classes: who
 * still has some to book, the ones that wait for a coach (L109), the coming ones and the ones that passed.
 */

export const ADMIN_SUBTITLE = "Ellas escogen el día y la hora; tú asignas el entrenador.";
export const WITHOUT_COACH_LEAD = "La más próxima va primero. Ábrela para asignar quién la da.";
export const VIEW_PARAM = "ver";
export const PAST_VIEW = "anteriores";

function ToBook({ athletes }: { athletes: readonly AthleteWithCredits[] }) {
  if (athletes.length === 0) return null;
  return (
    <section className={cn(sectionCard, "flex flex-col gap-2")} aria-labelledby="por-agendar">
      <h2 id="por-agendar" className="m-0 type-title font-bold">
        Con clases por agendar
      </h2>
      <ul className="m-0 list-none p-0">
        {athletes.map(({ id, name, available }) => (
          <li key={id} className={cn("flex items-center justify-between gap-3 py-row", listDivider)}>
            <div className="flex min-w-0 flex-col gap-1">
              <p className={rowName}>{name}</p>
              <p className={rowMeta}>{`${classCount(available)} por agendar`}</p>
            </div>
            <Link
              href={bookForHref(id)}
              aria-label={`Agendar clase a ${name}`}
              className={cn("hit-44 shrink-0 rounded-inner type-meta font-semibold no-underline", shellCyanText, adminFocus)}
            >
              Agendar
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function AdminClasses({
  classes,
  athletes,
  isPast,
  today,
}: {
  classes: readonly PersonalizedClass[];
  athletes: readonly AthleteWithCredits[];
  /** Whether "Anteriores" is the open view. */
  isPast: boolean;
  today: string;
}) {
  const { upcoming, past } = splitClasses(classes, today);
  const waiting = upcoming.filter(needsCoach);
  const rows = { reader: "admin", today, hrefFor: ADMIN_PERSONALIZED.detail } as const;
  return (
    <div className="flex flex-col gap-section">
      <p className={cn(pageSubtitle, "mt-0")}>{ADMIN_SUBTITLE}</p>
      <SegmentedLinks
        label="Ver clases"
        items={[
          { label: "Próximas", href: ADMIN_PERSONALIZED.list, current: !isPast },
          { label: "Anteriores", href: `${ADMIN_PERSONALIZED.list}?${VIEW_PARAM}=${PAST_VIEW}`, current: isPast },
        ]}
      />
      {isPast ? null : (
        <>
          <ClassSection id="sin-entrenador" title="Sin entrenador" lead={WITHOUT_COACH_LEAD} classes={waiting} {...rows} />
          <ToBook athletes={athletes} />
        </>
      )}
      <ClassSection
        id="clases"
        title={isPast ? "Anteriores y canceladas" : "Próximas clases"}
        empty={isPast ? "No hay clases en los últimos 3 meses." : waiting.length ? undefined : "No hay clases personalizadas agendadas."}
        classes={isPast ? past : upcoming.filter((item) => !needsCoach(item))}
        {...rows}
      />
      <div className="flex">
        <Link href={ADMIN_PERSONALIZED.book} className={cn(primaryButton, "w-full md:w-auto")}>
          Agendar clase
        </Link>
      </div>
    </div>
  );
}
