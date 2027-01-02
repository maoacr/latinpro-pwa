"use client";

import { cn } from "cn";
import { PhoneIcon, SearchIcon } from "lucide-react";
import Link from "@/components/navigation/app-link";
import { useState } from "react";

import {
  adminFocus,
  listDivider,
  pageSubtitle,
  pageTitle,
  rowMeta,
  rowName,
  sectionCard,
  segmentItem,
  segmentTrack,
} from "@/components/admin/athletes/styles";
import { Icon } from "@/components/app-shell/icons";
import { badgeTones } from "@/components/payments/styles";
import { type CoachAthlete, filterAthletes, telHref, trainingFilters } from "@/lib/coach-athletes/athletes";
import { coachAthletePath } from "@/lib/coach-athletes/paths";
import { scopeLabel } from "@/lib/training/scope";

import { callButton } from "./styles";

/*
 * "Entrenador · movil|tablet|escritorio · deportistas" (brief 5.3, ADR-0036): the athletes of
 * her groups, with the search and the level filter of the artboard. Both work in the browser,
 * so no name reaches the address nor the logs of the server.
 *
 * Not in the artboard: the button that calls the emergency contact and the mark of a health
 * alert, which says that there is one and not which. In an accident both are one tap away.
 */

export const LIST_SUBTITLE = "Las deportistas de tus grupos.";
export const SEARCH_LABEL = "Buscar deportista";
export const ALL_LEVELS = "Todas";
export const EMPTY_TITLE = "Aún no tienes deportistas";
export const EMPTY_TEXT = "Aparecen aquí cuando la administración las asigna a tus grupos.";
export const NO_MATCHES = "Ninguna deportista coincide con la búsqueda o el filtro.";
export const HEALTH_ALERT = "Alerta de salud";
export const NO_EMERGENCY = "Sin contacto de emergencia";

function EmptyList() {
  return (
    <section className={sectionCard} aria-labelledby="sin-deportistas">
      <div className="flex flex-col items-center gap-4 p-6 text-center">
        <Icon name="users" className="size-10 text-muted-foreground" />
        <div>
          <h2 id="sin-deportistas" className={cn(pageTitle, "md:text-[1.75rem]")}>
            {EMPTY_TITLE}
          </h2>
          <p className={pageSubtitle}>{EMPTY_TEXT}</p>
        </div>
      </div>
    </section>
  );
}

function AthleteRow({ athlete }: { athlete: CoachAthlete }) {
  const training = athlete.training.map(scopeLabel).join(", ");
  return (
    <li className={cn("flex items-center gap-3", listDivider)}>
      <Link
        href={coachAthletePath(athlete.id)}
        className={cn(
          "flex min-w-0 flex-1 items-center justify-between gap-3 rounded-lg py-4 text-foreground no-underline",
          adminFocus,
        )}
      >
        <span className="flex min-w-0 flex-col items-start gap-1">
          <span className={rowName}>{athlete.name}</span>
          <span className={rowMeta}>{training}</span>
          {athlete.emergency ? null : <span className={rowMeta}>{NO_EMERGENCY}</span>}
          {athlete.hasHealthAlert ? <span className={cn(badgeTones.award, "mt-1")}>{HEALTH_ALERT}</span> : null}
        </span>
        <Icon name="chevron" className="size-4.5 shrink-0 text-muted-foreground" />
      </Link>
      {athlete.emergency ? (
        <a
          href={telHref(athlete.emergency.phone)}
          aria-label={`Llamar al contacto de emergencia de ${athlete.name}`}
          className={callButton}
        >
          <PhoneIcon aria-hidden="true" className="size-4.5" />
        </a>
      ) : null}
    </li>
  );
}

export function CoachAthleteList({ athletes }: { athletes: readonly CoachAthlete[] }) {
  const [query, setQuery] = useState("");
  const [training, setTraining] = useState<string | null>(null);
  const filters = trainingFilters(athletes);
  const shown = filterAthletes(athletes, { query, training });

  if (athletes.length === 0) return <EmptyList />;
  return (
    <div className="flex flex-col gap-6">
      <p className={cn(pageSubtitle, "mt-0")}>{LIST_SUBTITLE}</p>
      <label
        className={cn(
          "flex h-13 items-center gap-2 rounded-lg border border-input bg-background/50 px-4",
          "has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring has-focus-visible:outline-solid",
        )}
      >
        <SearchIcon aria-hidden="true" className="size-4.5 shrink-0 text-muted-foreground" />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label={SEARCH_LABEL}
          placeholder={SEARCH_LABEL}
          maxLength={64}
          autoComplete="off"
          className="h-full min-w-0 flex-1 border-0 bg-transparent text-base font-medium text-foreground outline-none placeholder:text-muted-foreground"
        />
      </label>
      {filters.length > 1 ? (
        <div role="group" aria-label="Filtrar por nivel" className={segmentTrack}>
          {[null, ...filters].map((option) => (
            <button
              key={option ?? ALL_LEVELS}
              type="button"
              aria-pressed={training === option}
              onClick={() => setTraining(option)}
              className={cn(segmentItem(training === option), "cursor-pointer border-0", training !== option && "bg-transparent")}
            >
              {option ?? ALL_LEVELS}
            </button>
          ))}
        </div>
      ) : null}
      <section className={cn(sectionCard, "py-2 md:py-4")} aria-label="Lista de deportistas">
        {shown.length ? (
          <ul className="m-0 list-none p-0">
            {shown.map((athlete) => (
              <AthleteRow key={athlete.id} athlete={athlete} />
            ))}
          </ul>
        ) : null}
        <p role="status" className={cn(rowMeta, "py-4 text-center empty:hidden")}>
          {shown.length ? null : NO_MATCHES}
        </p>
      </section>
    </div>
  );
}
