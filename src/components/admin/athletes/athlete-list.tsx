import { cn } from "cn";
import { SearchIcon } from "lucide-react";
import Form from "next/form";
import Link from "@/components/navigation/app-link";
import { FormPending } from "@/components/navigation/form-pending";

import { SegmentedLinks } from "@/components/admin/segmented-links";
import { ImageAnswerBadge } from "@/components/image-use/image-use-card";
import { Avatar } from "@/components/photos/avatar";
import {
  ATHLETES_PATH,
  type AthleteFilters,
  NEW_ATHLETE_PATH,
  type PhotoFilter,
  STATUSES,
  STATUS_FILTER_LABEL,
  athleteFiltersHref,
  athleteProfilePath,
} from "@/lib/athletes/filters";
import type { AthleteListItem } from "@/lib/athletes/list";
import { LEVELS, MODALITIES, MODALITY_LABEL, levelName, scopeLabel } from "@/lib/training/scope";

import {
  adminFocus,
  listDivider,
  pageTitle,
  primaryButton,
  rowMeta,
  rowName,
  sectionCard,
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

/** Who can be published (ADR-0040): "no" is also whoever has not answered. */
const PHOTO_ITEMS: ReadonlyArray<{ label: string; photos: PhotoFilter | null }> = [
  { label: "Fotos: todas", photos: null },
  { label: "Con permiso", photos: "si" },
  { label: "Sin permiso", photos: "no" },
];

export function athleteMeta(athlete: AthleteListItem) {
  return athlete.enrollments.length
    ? athlete.enrollments.map(scopeLabel).join(", ")
    : NO_ENROLLMENT;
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
          {filters.photos ? <input type="hidden" name="fotos" value={filters.photos} /> : null}
        </label>
        <FormPending />
      </Form>

      <div className="flex flex-col gap-2">
        <SegmentedLinks
          label="Estado"
          items={STATUSES.map((status) => ({
            label: STATUS_FILTER_LABEL[status],
            href: athleteFiltersHref(filters, { status }),
            current: filters.status === status,
          }))}
        />
        <SegmentedLinks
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
        <SegmentedLinks
          label="Nivel"
          items={[
            {
              label: "Todos los niveles",
              href: athleteFiltersHref(filters, { level: null }),
              current: filters.level === null,
            },
            ...LEVELS.map((level) => ({
              label: levelName(level),
              href: athleteFiltersHref(filters, { level }),
              current: filters.level === level,
            })),
          ]}
        />
        <SegmentedLinks
          label="Permiso de fotos y videos"
          items={PHOTO_ITEMS.map(({ label, photos }) => ({
            label,
            href: athleteFiltersHref(filters, { photos }),
            current: filters.photos === photos,
          }))}
        />
      </div>
    </>
  );
}

function isUnfiltered(filters: AthleteFilters) {
  return (
    !filters.q && filters.status === "active" && !filters.modality && filters.level === null && !filters.photos
  );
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
                      "flex items-center gap-4 rounded-lg py-4 text-foreground no-underline",
                      adminFocus,
                    )}
                  >
                    <Avatar initials={athlete.initials} photoUrl={athlete.photoUrl} />
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className={rowName}>{athlete.name}</span>
                      <span className={rowMeta}>{athleteMeta(athlete)}</span>
                    </span>
                    {athlete.imageAnswer ? <ImageAnswerBadge answer={athlete.imageAnswer} /> : null}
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
