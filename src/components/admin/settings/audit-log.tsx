import { cn } from "cn";
import { ArrowRightIcon, SearchIcon } from "lucide-react";
import Form from "next/form";
import Link from "@/components/navigation/app-link";
import { FormPending } from "@/components/navigation/form-pending";

import { listDivider, rowMeta, rowName, secondaryButton, sectionCard } from "@/components/admin/athletes/styles";
import { SegmentedLinks } from "@/components/admin/segmented-links";
import { shellCyanText, shellFocus, shellSoftText } from "@/components/app-shell/shell-styles";
import { DateControl } from "@/components/forms/field";
import { fieldControl, fieldLabel } from "@/components/forms/styles";
import { emptyCard, emptyTitle } from "@/components/payments/styles";
import type { AuditEntry } from "@/lib/audit/describe";
import {
  AUDIT_AREAS,
  AUDIT_PATH,
  type AuditFilters,
  MAX_QUERY,
  areaParam,
  auditHref,
  isFiltered,
} from "@/lib/audit/filters";
import type { AuditLine } from "@/lib/audit/lines";

/*
 * "Admin · movil|tablet|escritorio · auditoria [sin resultados]": who changed what and when, with
 * filters by person, section and day (ADR-0036, L99). The artboard has three sections and no
 * dates; here are the ones of the menu, and the dates its "Sin resultados" speaks of. Under each
 * step goes the value before and after. Rendered on the server; the filters are links and a form.
 */

export const AUDIT_SUBTITLE = "Quién cambió qué y cuándo.";

/** Lines in sight; a longer step folds the rest. */
const OPEN_LINES = 5;

function FilterField({ id, label, className, children }: { id: string; label: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-2", className)}>
      <label htmlFor={id} className={fieldLabel}>
        {label}
      </label>
      {children}
    </div>
  );
}

function AuditFiltersBar({ filters }: { filters: AuditFilters }) {
  const area = areaParam(filters.area);
  return (
    <div className="flex flex-col gap-4">
      {/* The fields are the browser's: with other filters in the address they start again. */}
      <Form
        key={auditHref(filters, {})}
        action={AUDIT_PATH}
        role="search"
        aria-label="Auditoría"
        className="grid grid-cols-2 items-end gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1fr)_11rem_11rem_auto]"
      >
        {area ? <input type="hidden" name="seccion" value={area} /> : null}
        <FilterField id="auditoria-persona" label="Persona" className="col-span-2 md:col-span-3 lg:col-span-1">
          <span className="relative block min-w-0">
            <SearchIcon
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-4 size-4.5 -translate-y-1/2 text-muted-foreground"
            />
            <input
              id="auditoria-persona"
              type="search"
              name="q"
              defaultValue={filters.q}
              placeholder="Nombre o usuario"
              maxLength={MAX_QUERY}
              autoComplete="off"
              className={cn(fieldControl, "pl-11")}
            />
          </span>
        </FilterField>
        <FilterField id="auditoria-desde" label="Desde">
          <DateControl id="auditoria-desde" type="date" name="desde" defaultValue={filters.from} />
        </FilterField>
        <FilterField id="auditoria-hasta" label="Hasta">
          <DateControl id="auditoria-hasta" type="date" name="hasta" defaultValue={filters.to} />
        </FilterField>
        <button type="submit" className={cn(secondaryButton, "col-span-2 h-13 min-w-0 md:col-span-1")}>
          Filtrar
        </button>
        <FormPending />
      </Form>
      <SegmentedLinks
        label="Sección"
        items={[
          { label: "Todas", href: auditHref(filters, { area: null }), current: filters.area === null },
          ...AUDIT_AREAS.map(({ value, label }) => ({
            label,
            href: auditHref(filters, { area: value }),
            current: filters.area === value,
          })),
        ]}
      />
    </div>
  );
}

const foldSummary = cn("w-fit cursor-pointer rounded-lg font-semibold", shellCyanText, shellFocus);
const lineText = "m-0 text-[0.8125rem] leading-[1.5] font-medium wrap-anywhere text-foreground";

function Line({ label, text, from, more }: AuditLine) {
  const content = (
    <>
      <span className={shellSoftText}>{label}:</span>{" "}
      {from ? (
        <>
          {from} <ArrowRightIcon aria-hidden="true" className="inline size-3.5 align-[-0.125em] text-muted-foreground" />
          <span className="sr-only">pasó a</span>{" "}
        </>
      ) : null}
      {text}
    </>
  );
  if (!more) return <p className={lineText}>{content}</p>;
  return (
    <div className={lineText}>
      {content}
      <details>
        <summary className={foldSummary}>Ver nombres</summary>
        {more}
      </details>
    </div>
  );
}

const lineList = (lines: readonly AuditLine[]) => lines.map((line, index) => <Line key={index} {...line} />);

function Entry({ title, about, when, lines }: AuditEntry) {
  const folded = lines.slice(OPEN_LINES);
  return (
    <li className={cn("flex flex-col gap-1 py-4", listDivider)}>
      <p className={cn(rowName, "leading-[1.35] wrap-anywhere")}>{title}</p>
      <p className={cn(rowMeta, "wrap-anywhere")}>{about ? `${about} · ${when}` : when}</p>
      {lineList(lines.slice(0, OPEN_LINES))}
      {folded.length ? (
        <details className="text-[0.8125rem] leading-[1.5]">
          <summary className={foldSummary}>{`Ver ${folded.length} más`}</summary>
          {lineList(folded)}
        </details>
      ) : null}
    </li>
  );
}

function NoResults({ filters }: { filters: AuditFilters }) {
  if (!isFiltered(filters)) {
    return (
      <section className={emptyCard} aria-labelledby="auditoria-vacia">
        <h2 id="auditoria-vacia" className={emptyTitle}>
          {filters.page > 1 ? "No hay más cambios" : "Aún no hay cambios"}
        </h2>
      </section>
    );
  }
  return (
    <section className={emptyCard} aria-labelledby="auditoria-sin-resultados">
      <SearchIcon aria-hidden="true" className={cn("size-10", shellCyanText)} />
      <h2 id="auditoria-sin-resultados" className={emptyTitle}>
        Sin resultados
      </h2>
      <p className={cn("m-0 text-[0.9375rem] leading-[1.55]", shellSoftText)}>
        No hay cambios con estos filtros. Prueba con otra fecha o persona.
      </p>
      <Link href={AUDIT_PATH} className={cn(secondaryButton, "mt-1")}>
        Limpiar filtros
      </Link>
    </section>
  );
}

export function AuditLog({
  filters,
  entries,
  hasMore,
}: {
  filters: AuditFilters;
  entries: readonly AuditEntry[];
  hasMore: boolean;
}) {
  const { page } = filters;
  return (
    <div className="flex flex-col gap-6">
      <p className={cn("m-0 text-[0.9375rem] leading-[1.55]", shellSoftText)}>{AUDIT_SUBTITLE}</p>
      <AuditFiltersBar filters={filters} />
      {entries.length ? (
        <section className={cn(sectionCard, "py-2 md:py-4")} aria-label="Cambios">
          <ul className="m-0 list-none p-0">
            {entries.map((entry) => (
              <Entry key={entry.id} {...entry} />
            ))}
          </ul>
        </section>
      ) : (
        <NoResults filters={filters} />
      )}
      {page > 1 || hasMore ? (
        <nav aria-label="Páginas" className="flex flex-wrap gap-4">
          {page > 1 ? (
            <Link href={auditHref(filters, { page: page - 1 })} className={secondaryButton}>
              Más recientes
            </Link>
          ) : null}
          {hasMore ? (
            <Link href={auditHref(filters, { page: page + 1 })} className={secondaryButton}>
              Anteriores
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
