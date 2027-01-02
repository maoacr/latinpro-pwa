import { cn } from "cn";

import { sectionCard } from "@/components/admin/athletes/styles";
import { cardText, indicatorValue } from "@/components/home/styles";
import { shellCard } from "@/components/app-shell/shell-styles";
import { ProgressBar } from "@/components/progress-bar";
import { percent } from "@/lib/attendance/classes";
import { type PersonalizedSummary, count } from "@/lib/personalized/classes";
import { monthName } from "@/lib/plans/plan-choice";

/*
 * "Deportista · … · creditos": Comprados, Agendados, Tomados and Restantes of the month, as "Pagadas" and "Por agendar" (L109), and
 * the progress bar; "Admin · … · ficha" shows only the ones left and the scheduled ones. It
 * counts classes, because a credit is a word of the academy, not of the athlete.
 */

const tile = cn("flex flex-col gap-2 rounded-3xl p-4", shellCard);

export function SummaryTiles({ items }: { items: ReadonlyArray<{ label: string; value: number }> }) {
  return (
    <dl className={cn("m-0 grid grid-cols-2 gap-4", items.length > 2 && "md:grid-cols-4")}>
      {items.map(({ label, value }) => (
        <div key={label} className={tile}>
          <dt className="text-[0.8125rem] leading-[normal] font-medium text-muted-foreground">{label}</dt>
          <dd className={cn("m-0", indicatorValue)}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** What else counts this month: the ones that came from last month, a missed one, the next month's. */
export function summaryNotes({ carriedIn, missed, available, bookable, month }: PersonalizedSummary): string[] {
  const nextOnly = bookable - available;
  const next = monthName(`${nextMonth(month)}-01`);
  return [
    carriedIn > 0 ? `${count(carriedIn, "clase viene", "clases vienen")} del mes pasado.` : null,
    missed > 0 ? `Faltaste a ${count(missed, "clase, que se descuenta", "clases, que se descuentan")}.` : null,
    nextOnly > 0 ? `Ya puedes agendar ${count(nextOnly, "clase", "clases")} de ${next}.` : null,
  ].filter((text) => text !== null);
}

function nextMonth(month: string): string {
  const [year, value] = month.split("-").map(Number);
  return new Date(Date.UTC(year, value, 1)).toISOString().slice(0, 7);
}

export function MonthSummary({ summary }: { summary: PersonalizedSummary }) {
  const { purchased, carriedIn, scheduled, taken, available } = summary;
  const total = purchased + carriedIn;
  const share = percent(taken, total);
  const notes = summaryNotes(summary);
  return (
    <>
      <SummaryTiles
        items={[
          { label: "Pagadas", value: purchased },
          { label: "Agendadas", value: scheduled },
          { label: "Tomadas", value: taken },
          { label: "Por agendar", value: available },
        ]}
      />
      {share === null && notes.length === 0 ? null : (
        <section className={cn(sectionCard, "flex flex-col gap-3")} aria-label="Avance del mes">
          {share === null ? null : (
            <>
              <p className={cn(cardText, "flex justify-between gap-4")}>
                <span>{`${taken} de ${count(total, "clase tomada", "clases tomadas")}`}</span>
                <span>{`${share} %`}</span>
              </p>
              <ProgressBar value={Math.min(share, 100)} label="Clases personalizadas tomadas este mes" />
            </>
          )}
          {notes.length ? <p className={cardText}>{notes.join(" ")}</p> : null}
        </section>
      )}
    </>
  );
}
