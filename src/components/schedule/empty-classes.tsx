import { cn } from "cn";

import { pageSubtitle, pageTitle, sectionCard } from "@/components/admin/athletes/styles";
import { Icon } from "@/components/app-shell/icons";

/** "Deportista · … · mis clases vacio", also shown to a coach without groups. */

export const EMPTY_TITLE = "No tienes clases programadas";
export const EMPTY_TEXT = "Cuando la academia te asigne clases, aparecerán aquí.";

export function EmptyClasses() {
  return (
    <section className={sectionCard} aria-labelledby="clases-vacio">
      <div className="flex flex-col items-center gap-4 p-6 text-center">
        <Icon name="calendar" className="size-10 text-muted-foreground" />
        <div>
          <h2 id="clases-vacio" className={cn(pageTitle, "md:text-[1.75rem]")}>
            {EMPTY_TITLE}
          </h2>
          <p className={pageSubtitle}>{EMPTY_TEXT}</p>
        </div>
      </div>
    </section>
  );
}
