import { cn } from "cn";
import Link from "@/components/navigation/app-link";

import { note, primaryButton } from "@/components/admin/athletes/styles";
import { type PersonalizedClass, type PersonalizedSummary, splitClasses } from "@/lib/personalized/classes";
import { ADMIN_PERSONALIZED, bookForHref } from "@/lib/personalized/paths";

import { ClassSection } from "./class-list";
import { SummaryTiles } from "./month-summary";

/** "Personalizados" of "Admin · movil|tablet|escritorio · ficha": what she has left and her classes. */
export function ProfileClasses({
  athleteId,
  summary,
  classes,
  today,
  isActive,
}: {
  athleteId: string;
  summary: PersonalizedSummary;
  classes: readonly PersonalizedClass[];
  today: string;
  /** Classes are only booked for an active athlete. */
  isActive: boolean;
}) {
  const { upcoming, past } = splitClasses(classes, today);
  const { available, bookable, scheduled } = summary;
  const rows = { reader: "profile", today, hrefFor: ADMIN_PERSONALIZED.detail } as const;
  return (
    <>
      <SummaryTiles
        items={[
          { label: "Por agendar este mes", value: available },
          { label: "Agendadas este mes", value: scheduled },
        ]}
      />
      {bookable > 0 && isActive ? (
        <div className="flex">
          <Link href={bookForHref(athleteId)} className={cn(primaryButton, "w-full md:w-auto")}>
            Agendar clase
          </Link>
        </div>
      ) : (
        <p role="note" className={cn(note, "m-0")}>
          {isActive
            ? "No tiene clases personalizadas por agendar. Se agregan cuando confirmas un pago que las incluye."
            : "Para agendarle clases, primero reactívala."}
        </p>
      )}
      <ClassSection id="proximas" title="Próximas" classes={upcoming} {...rows} />
      <ClassSection id="anteriores" title="Anteriores y canceladas" classes={past} {...rows} />
    </>
  );
}
