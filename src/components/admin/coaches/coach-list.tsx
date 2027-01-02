import { cn } from "cn";
import Link from "@/components/navigation/app-link";

import {
  adminFocus,
  listDivider,
  pageSubtitle,
  cardHeading,
  primaryButton,
  rowMeta,
  rowName,
  sectionCard,
} from "@/components/admin/athletes/styles";
import { Icon } from "@/components/app-shell/icons";
import { shellCyanText } from "@/components/app-shell/shell-styles";
import { Avatar } from "@/components/photos/avatar";
import type { CoachListItem } from "@/lib/coaches/list";
import { NEW_COACH_PATH, coachPath } from "@/lib/coaches/schema";
import { coachHoursPath } from "@/lib/hours/paths";

/*
 * Admin coach list ("Admin · movil|tablet|escritorio · entrenadores" and "entrenadores
 * vacio"): one row per coach with her photo, disciplines, number of groups and
 * status, and "Nuevo entrenador". The page title comes from the shell. Rendered on the
 * server.
 *
 * The coaches who left are apart, under the button, with their reason (L80).
 *
 * The artboard's "Ver" opens a coach profile that has no design yet (ADR-0030: no
 * screen without its design); in its place, "Editar" opens her data.
 */

export const EMPTY_TITLE = "Aún no hay entrenadores";
export const EMPTY_TEXT = "Agrega la primera entrenadora para asignarle grupos.";

export const NO_PERSONALIZED = "No da personalizadas";
export const LEFT_TITLE = "Dados de baja";
export const NO_ACTIVE = "No hay entrenadores activos.";

export function coachMeta({ disciplines, groupCount, status, reason, takesPersonalized }: CoachListItem) {
  if (status !== "active") return `Motivo: ${reason}`;
  const groups = groupCount === 1 ? "1 grupo" : `${groupCount} grupos`;
  return [...disciplines, groups, "Activo", ...(takesPersonalized ? [] : [NO_PERSONALIZED])].join(" · ");
}

const rowLink = cn("hit-44 type-meta font-semibold no-underline", shellCyanText, adminFocus);

function NewCoachLink() {
  return (
    <Link href={NEW_COACH_PATH} className={cn(primaryButton, "w-full md:w-auto")}>
      Nuevo entrenador
    </Link>
  );
}

function CoachRows({ coaches }: { coaches: readonly CoachListItem[] }) {
  return (
    <ul className="m-0 list-none p-0">
      {coaches.map((coach) => (
        <li key={coach.id} className={cn("flex items-center gap-3 py-row", listDivider)}>
          <Avatar initials={coach.initials} photoUrl={coach.photoUrl} />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className={rowName}>{coach.name}</span>
            <span className={rowMeta}>{coachMeta(coach)}</span>
          </div>
          <div className="flex shrink-0 items-center gap-5">
            {coach.status === "active" ? (
              <Link href={coachHoursPath(coach.id)} aria-label={`Horario de ${coach.name}`} className={rowLink}>
                Horario
              </Link>
            ) : null}
            <Link href={coachPath(coach.id)} aria-label={`Editar a ${coach.name}`} className={rowLink}>
              Editar
            </Link>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function CoachList({ coaches }: { coaches: CoachListItem[] }) {
  if (coaches.length === 0) {
    return (
      <section className={sectionCard} aria-labelledby="entrenadores-vacio">
        <div className="flex flex-col items-center gap-3 p-2 text-center">
          <Icon name="user" className="size-8 text-muted-foreground" />
          <div>
            <h2 id="entrenadores-vacio" className={cardHeading}>
              {EMPTY_TITLE}
            </h2>
            <p className={pageSubtitle}>{EMPTY_TEXT}</p>
          </div>
          <NewCoachLink />
        </div>
      </section>
    );
  }

  const active = coaches.filter(({ status }) => status === "active");
  const left = coaches.filter(({ status }) => status !== "active");

  return (
    <div className="flex flex-col gap-section">
      <section className={sectionCard} aria-label="Lista de entrenadores">
        {active.length ? <CoachRows coaches={active} /> : <p className={cn(rowMeta, "text-center")}>{NO_ACTIVE}</p>}
      </section>
      <div className="mt-3 flex">
        <NewCoachLink />
      </div>
      {left.length ? (
        <section className={sectionCard} aria-labelledby="entrenadores-de-baja">
          <h2 id="entrenadores-de-baja" className="m-0 mb-2 type-title font-bold">
            {LEFT_TITLE}
          </h2>
          <CoachRows coaches={left} />
        </section>
      ) : null}
    </div>
  );
}
