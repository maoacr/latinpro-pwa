import { cn } from "cn";
import Link from "next/link";

import {
  adminFocus,
  listDivider,
  pageSubtitle,
  pageTitle,
  primaryButton,
  rowMeta,
  rowName,
  sectionCard,
} from "@/components/admin/athletes/styles";
import { Icon } from "@/components/app-shell/icons";
import { shellCyanText } from "@/components/app-shell/shell-styles";
import { Avatar } from "@/components/photos/avatar";
import type { CoachListItem, CoachStatus } from "@/lib/coaches/list";
import { NEW_COACH_PATH, coachPath } from "@/lib/coaches/schema";
import { coachHoursPath } from "@/lib/hours/paths";

/*
 * Admin coach list ("Admin · movil|tablet|escritorio · entrenadores" and "entrenadores
 * vacio"): one row per coach with her photo, disciplines, number of groups and
 * status, and "Nuevo entrenador". The page title comes from the shell. Rendered on the
 * server.
 *
 * The artboard's "Ver" opens a coach profile that has no design yet (ADR-0030: no
 * screen without its design); in its place, "Editar" opens her data.
 */

export const EMPTY_TITLE = "Aún no hay entrenadores";
export const EMPTY_TEXT = "Agrega la primera entrenadora para asignarle grupos.";

const STATUS_LABEL: Record<CoachStatus, string> = {
  active: "Activo",
  inactive: "Inactivo",
  retired: "Retirado",
};

export const NO_HOURS = "Sin horas para personalizadas";

export function coachMeta({ disciplines, groupCount, status, hasHours }: CoachListItem) {
  const groups = groupCount === 1 ? "1 grupo" : `${groupCount} grupos`;
  const hours = status === "active" && !hasHours ? [NO_HOURS] : [];
  return [...disciplines, groups, STATUS_LABEL[status], ...hours].join(" · ");
}

const rowLink = cn("text-sm font-semibold no-underline", shellCyanText, adminFocus);

function NewCoachLink() {
  return (
    <Link href={NEW_COACH_PATH} className={cn(primaryButton, "w-full md:w-auto")}>
      Nuevo entrenador
    </Link>
  );
}

export function CoachList({ coaches }: { coaches: CoachListItem[] }) {
  if (coaches.length === 0) {
    return (
      <section className={sectionCard} aria-labelledby="entrenadores-vacio">
        <div className="flex flex-col items-center gap-4 p-6 text-center">
          <Icon name="user" className="size-10 text-muted-foreground" />
          <div>
            <h2 id="entrenadores-vacio" className={cn(pageTitle, "md:text-[1.75rem]")}>
              {EMPTY_TITLE}
            </h2>
            <p className={pageSubtitle}>{EMPTY_TEXT}</p>
          </div>
          <NewCoachLink />
        </div>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <section className={sectionCard} aria-label="Lista de entrenadores">
        <ul className="m-0 list-none p-0">
          {coaches.map((coach) => (
            <li key={coach.id} className={cn("flex items-center gap-4 py-4", listDivider)}>
              <Avatar initials={coach.initials} photoUrl={coach.photoUrl} />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className={rowName}>{coach.name}</span>
                <span className={rowMeta}>{coachMeta(coach)}</span>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-3 md:flex-row md:items-center md:gap-6">
                <Link href={coachHoursPath(coach.id)} aria-label={`Horario de ${coach.name}`} className={rowLink}>
                  Horario
                </Link>
                <Link href={coachPath(coach.id)} aria-label={`Editar a ${coach.name}`} className={rowLink}>
                  Editar
                </Link>
              </div>
            </li>
          ))}
        </ul>
      </section>
      <div className="mt-6 flex">
        <NewCoachLink />
      </div>
    </div>
  );
}
