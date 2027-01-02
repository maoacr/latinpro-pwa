
import { pageSubtitle, cardHeading, sectionCard } from "@/components/admin/athletes/styles";
import { Icon } from "@/components/app-shell/icons";

/** "Deportista · … · mis clases vacio", also shown to a coach without groups. */

export const EMPTY_TITLE = "No tienes clases programadas";
export const EMPTY_TEXT = "Cuando la academia te asigne clases, aparecerán aquí.";

export function EmptyClasses() {
  return (
    <section className={sectionCard} aria-labelledby="clases-vacio">
      <div className="flex flex-col items-center gap-3 p-2 text-center">
        <Icon name="calendar" className="size-8 text-muted-foreground" />
        <div>
          <h2 id="clases-vacio" className={cardHeading}>
            {EMPTY_TITLE}
          </h2>
          <p className={pageSubtitle}>{EMPTY_TEXT}</p>
        </div>
      </div>
    </section>
  );
}
