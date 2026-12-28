import { cn } from "cn";
import { SearchIcon } from "lucide-react";
import Form from "next/form";
import Link from "next/link";

import {
  ATHLETES_PATH,
  type AthleteFilters,
  NEW_ATHLETE_PATH,
  STATUSES,
  STATUS_FILTER_LABEL,
  athleteFiltersHref,
  athleteProfilePath,
} from "@/lib/athletes/filters";
import type { AthleteListEnrollment, AthleteListItem } from "@/lib/athletes/list";
import { LEVELS, MODALITIES, MODALITY_LABEL } from "@/lib/athletes/schema";

import {
  adminFocus,
  listDivider,
  pageTitle,
  primaryButton,
  rowMeta,
  rowName,
  sectionCard,
  segmentItem,
  segmentTrack,
} from "./styles";

/*
 * Admin athlete list ("Admin · movil|tablet|escritorio · deportistas"): search, status
 * and level segmented filters (plus modality, same component), the list card and
 * "Nueva deportista". Rendered on the server; filters are links / a GET form.
 */

export const SEARCH_LABEL = "Buscar por nombre o usuario";
export const EMPTY_TITLE = "Aún no hay deportistas";
export const NO_MATCHES = "Ninguna deportista coincide con la búsqueda o los filtros.";
export const NO_ENROLLMENT = "Sin disciplina asignada";

function enrollmentLabel(enrollment: AthleteListEnrollment) {
  const first =
    enrollment.modality === "competitive" && enrollment.level !== null
      ? `Nivel ${enrollment.level}`
      : MODALITY_LABEL[enrollment.modality];
  return `${first} · ${enrollment.discipline}`;
}

export function athleteMeta(athlete: AthleteListItem) {
  return athlete.enrollments.length
    ? athlete.enrollments.map(enrollmentLabel).join(", ")
    : NO_ENROLLMENT;
}

function Segment({
  label,
  items,
}: {
  label: string;
  items: Array<{ label: string; href: string; current: boolean }>;
}) {
  return (
    <div role="group" aria-label={label} className={segmentTrack}>
      {items.map((item) => (
        <Link
          key={item.label}
          href={item.href}
          aria-current={item.current ? "true" : undefined}
          className={segmentItem(item.current)}
        >
          {item.label}
        </Link>
      ))}
    </div>
  );
}

export function AthleteFiltersBar({ filters }: { filters: AthleteFilters }) {
  return (
    <>
      <Form action={ATHLETES_PATH} role="search" aria-label="Deportistas">
        <label
          className={cn(
            "flex h-13 items-center gap-2 rounded-lg border border-input bg-background/50 px-4",
            "has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring has-focus-visible:outline-solid",
          )}
        >
          <SearchIcon aria-hidden="true" className="size-4.5 shrink-0 text-muted-foreground" />
          <input
            type="search"
            name="q"
            defaultValue={filters.q}
            aria-label={SEARCH_LABEL}
            placeholder={SEARCH_LABEL}
            maxLength={64}
            autoComplete="off"
            className="h-full min-w-0 flex-1 border-0 bg-transparent text-[0.9375rem] font-medium text-foreground outline-none placeholder:text-muted-foreground"
          />
          {filters.status !== "active" ? (
            <input type="hidden" name="estado" value={filters.status} />
          ) : null}
          {filters.modality ? <input type="hidden" name="modalidad" value={filters.modality} /> : null}
          {filters.level !== null ? (
            <input type="hidden" name="nivel" value={filters.level} />
          ) : null}
        </label>
      </Form>

      <div className="flex flex-col gap-2">
        <Segment
          label="Estado"
          items={STATUSES.map((status) => ({
            label: STATUS_FILTER_LABEL[status],
            href: athleteFiltersHref(filters, { status }),
            current: filters.status === status,
          }))}
        />
        <Segment
          label="Modalidad"
          items={[
            {
              label: "Todas las modalidades",
              href: athleteFiltersHref(filters, { modality: null }),
              current: filters.modality === null,
            },
            ...MODALITIES.map((modality) => ({
              label: MODALITY_LABEL[modality],
              href: athleteFiltersHref(filters, { modality }),
              current: filters.modality === modality,
            })),
          ]}
        />
        <Segment
          label="Nivel"
          items={[
            {
              label: "Todos los niveles",
              href: athleteFiltersHref(filters, { level: null }),
              current: filters.level === null,
            },
            ...LEVELS.map((level) => ({
              label: `Nivel ${level}`,
              href: athleteFiltersHref(filters, { level }),
              current: filters.level === level,
            })),
          ]}
        />
      </div>
    </>
  );
}

function isUnfiltered(filters: AthleteFilters) {
  return !filters.q && filters.status === "active" && !filters.modality && filters.level === null;
}

function NewAthleteLink() {
  return (
    <Link href={NEW_ATHLETE_PATH} className={cn(primaryButton, "w-full md:w-auto")}>
      Nueva deportista
    </Link>
  );
}

export function AthleteList({
  filters,
  athletes,
}: {
  filters: AthleteFilters;
  athletes: AthleteListItem[];
}) {
  const emptyAcademy = athletes.length === 0 && isUnfiltered(filters);

  return (
    <div className="flex flex-col gap-6">
      <AthleteFiltersBar filters={filters} />

      {emptyAcademy ? (
        <section className={sectionCard} aria-labelledby="deportistas-vacio">
          <div className="flex flex-col items-center gap-4 p-6 text-center">
            <h2 id="deportistas-vacio" className={cn(pageTitle, "md:text-[1.75rem]")}>
              {EMPTY_TITLE}
            </h2>
            <NewAthleteLink />
          </div>
        </section>
      ) : (
        <section className={sectionCard} aria-label="Lista de deportistas">
          {athletes.length ? (
            <ul className="m-0 list-none p-0">
              {athletes.map((athlete) => (
                <li
                  key={athlete.id}
                  className={cn(
                    "first:[&>a]:pt-0 last:[&>a]:pb-0 md:first:[&>a]:pt-4 md:last:[&>a]:pb-4",
                    listDivider,
                  )}
                >
                  <Link
                    href={athleteProfilePath(athlete.id)}
                    className={cn(
                      "flex flex-col gap-1 rounded-lg py-4 text-foreground no-underline",
                      adminFocus,
                    )}
                  >
                    <span className={cn(rowName, "block")}>{athlete.name}</span>
                    <span className={cn(rowMeta, "block")}>{athleteMeta(athlete)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className={cn(rowMeta, "py-4 text-center")}>{NO_MATCHES}</p>
          )}
        </section>
      )}

      {emptyAcademy ? null : (
        <div className="mt-6 flex">
          <NewAthleteLink />
        </div>
      )}
    </div>
  );
}
