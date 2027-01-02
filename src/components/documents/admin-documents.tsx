import { cn } from "cn";
import { SearchIcon } from "lucide-react";
import Form from "next/form";
import Link from "@/components/navigation/app-link";
import { FormPending } from "@/components/navigation/form-pending";

import { adminFocus, pageSubtitle, pageTitle, rowMeta, rowName, secondaryButton, sectionCard } from "@/components/admin/athletes/styles";
import { SegmentedLinks } from "@/components/admin/segmented-links";
import type { DocumentTotals, ListedDocument } from "@/lib/documents/data";
import { AUDIENCES, type Audience, type DeleteManyResult, documentCount, peopleCount } from "@/lib/documents/document";
import { PAGE_SIZE } from "@/lib/navigation/shown";
import { type DocumentFilters, PERIODS, documentFiltersHref, parseDocumentFilters } from "@/lib/documents/filters";
import { ADMIN_DOCUMENTS_PATH, personDocumentsPath } from "@/lib/documents/paths";
import type { RequestedDocument, SaveRequestAction, SwitchRequestAction } from "@/lib/documents/requests";
import type { ImageProgress } from "@/lib/image-use/data";

import { DeleteAll } from "./delete-all";
import { DocumentRow } from "./document-row";
import { RequestedDocuments } from "./requested-documents";

/*
 * "Admin · movil|tablet|escritorio · documentos" (brief 6.8), for the athletes or for the coaches:
 * what the academy requests with how many delivered it (ADR-0033, L88), and then every delivered
 * file, newest first, by person or document and by date. The filter "Por vencer" of the artboard
 * went away with the documents that expire (ADR-0036).
 */

export const DELIVERED_TITLE = "Archivos entregados";
export const SEARCH_LABEL: Record<Audience, string> = {
  athlete: "Buscar por deportista o documento",
  coach: "Buscar por entrenador o documento",
};
export const NONE_TEXT: Record<Audience, string> = {
  athlete: "Aún no hay ninguno. Los sube cada deportista desde su cuenta, o tú desde su perfil.",
  coach: "Aún no hay ninguno. Los sube cada entrenador desde su cuenta, o tú desde su perfil.",
};
const AUDIENCE_LABEL: Record<Audience, string> = { athlete: "Deportistas", coach: "Entrenadores" };
export const NO_MATCH_TITLE = "Sin resultados";
export const NO_MATCH_TEXT = "Prueba con otro nombre o quita los filtros.";

function Filters({ filters }: { filters: DocumentFilters }) {
  return (
    <div className="flex flex-col gap-4">
      <Form action={ADMIN_DOCUMENTS_PATH} role="search" aria-label={DELIVERED_TITLE}>
        <label
          className={cn(
            "flex h-13 items-center gap-2 rounded-lg border border-input bg-background/50 px-4",
            "has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring has-focus-visible:outline-solid",
          )}
        >
          <SearchIcon aria-hidden="true" className="size-4.5 shrink-0 text-muted-foreground" />
          <input
            key={filters.q}
            type="search"
            name="q"
            defaultValue={filters.q}
            aria-label={SEARCH_LABEL[filters.audience]}
            placeholder={SEARCH_LABEL[filters.audience]}
            maxLength={64}
            autoComplete="off"
            className="h-full min-w-0 flex-1 border-0 bg-transparent text-[0.9375rem] font-medium text-foreground outline-none placeholder:text-muted-foreground"
          />
          {filters.audience === "coach" ? <input type="hidden" name="de" value="entrenadores" /> : null}
          {filters.days !== null ? <input type="hidden" name="dias" value={filters.days} /> : null}
        </label>
        <FormPending />
      </Form>
      <SegmentedLinks
        label="Fecha"
        items={PERIODS.map(({ value, label }) => ({
          label,
          href: documentFiltersHref(filters, { days: value, shown: PAGE_SIZE }),
          current: filters.days === value,
        }))}
      />
    </div>
  );
}

function NoMatch({ audience }: { audience: Audience }) {
  return (
    <section className={cn(sectionCard, "flex flex-col items-center gap-4 text-center")} aria-label={DELIVERED_TITLE}>
      <div>
        <h3 className={cn(pageTitle, "md:text-[1.75rem]")}>{NO_MATCH_TITLE}</h3>
        <p className={pageSubtitle}>{NO_MATCH_TEXT}</p>
      </div>
      <Link href={documentFiltersHref(parseDocumentFilters({}), { audience })} className={secondaryButton}>
        Limpiar filtros
      </Link>
    </section>
  );
}

function List({ audience, documents }: { audience: Audience; documents: readonly ListedDocument[] }) {
  return (
    <section className={sectionCard} aria-label={DELIVERED_TITLE}>
      <ul className="m-0 list-none p-0">
        {documents.map((document) => (
          <DocumentRow
            key={document.id}
            document={document}
            label={`${document.name} de ${document.ownerName}`}
            title={
              <p className={cn(rowName, "leading-[1.4] break-words")}>
                <Link
                  href={personDocumentsPath(audience, document.ownerId)}
                  className={cn("rounded-sm text-foreground no-underline hover:underline", adminFocus)}
                >
                  {document.ownerName}
                </Link>
                {" · "}
                {document.name}
              </p>
            }
          />
        ))}
      </ul>
    </section>
  );
}

type AdminDocumentsProps = {
  filters: DocumentFilters;
  requests: readonly RequestedDocument[];
  permission?: ImageProgress | null;
  saveRequest: SaveRequestAction;
  switchRequest: SwitchRequestAction;
  documents: readonly ListedDocument[];
  /** There are more that match than the ones shown. */
  more: boolean;
  totals: DocumentTotals;
  deleteEvery: (typed: string) => Promise<DeleteManyResult>;
};

function DeliveredFiles({
  filters,
  documents,
  more,
  totals,
  deleteEvery,
}: Omit<AdminDocumentsProps, "requests" | "permission" | "saveRequest" | "switchRequest">) {
  const { audience } = filters;
  return (
    <div className="flex flex-col gap-4">
      <h2 className="m-0 mt-2 text-lg leading-[1.3] font-bold">{DELIVERED_TITLE}</h2>
      <Filters filters={filters} />
      {documents.length ? <List audience={audience} documents={documents} /> : <NoMatch audience={audience} />}
      {more ? (
        <Link
          href={documentFiltersHref(filters, { shown: filters.shown + PAGE_SIZE })}
          scroll={false}
          className={cn(secondaryButton, "w-full md:w-fit")}
        >
          Ver más
        </Link>
      ) : null}
      <div className="mt-2 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <p className={rowMeta}>
          En total, {documentCount(totals.documents)} de {peopleCount(totals.people, audience)}.
        </p>
        <DeleteAll
          label="Eliminar todos los documentos"
          text={`Se eliminarán ${documentCount(totals.documents)} de ${peopleCount(totals.people, audience)}. No se puede deshacer.`}
          action={deleteEvery}
        />
      </div>
    </div>
  );
}

export function AdminDocuments({ requests, permission, saveRequest, switchRequest, ...files }: AdminDocumentsProps) {
  const { audience } = files.filters;
  return (
    <div className="flex flex-col gap-6">
      <SegmentedLinks
        label="De quién"
        items={AUDIENCES.map((value) => ({
          label: AUDIENCE_LABEL[value],
          href: documentFiltersHref(parseDocumentFilters({}), { audience: value }),
          current: audience === value,
        }))}
      />
      <RequestedDocuments
        key={audience}
        audience={audience}
        requests={requests}
        permission={permission}
        saveRequest={saveRequest}
        switchRequest={switchRequest}
      />
      {files.totals.documents ? (
        <DeliveredFiles {...files} />
      ) : (
        <section className={cn(sectionCard, "flex flex-col gap-1")} aria-label={DELIVERED_TITLE}>
          <h2 className="m-0 text-lg leading-[1.3] font-bold">{DELIVERED_TITLE}</h2>
          <p className={rowMeta}>{NONE_TEXT[audience]}</p>
        </section>
      )}
    </div>
  );
}
