"use client";

import { cn } from "cn";
import Link from "next/link";
import { useRef } from "react";

import { note, pageSubtitle, secondaryButton } from "@/components/admin/athletes/styles";
import {
  type Audience,
  type ChecklistItem,
  type DeleteDocumentAction,
  type DeleteManyResult,
  documentCount,
  progressText,
} from "@/lib/documents/document";
import { documentFiltersHref, parseDocumentFilters } from "@/lib/documents/filters";
import { personUploadPath } from "@/lib/documents/paths";

import { DocumentChecklist } from "./checklist";
import { DeleteAll } from "./delete-all";

/*
 * "Documentos" of an athlete or a coach, as the admin opens it (brief 6.2): what is pending, and
 * upload, see, delete one or all.
 */

export const EMPTY = {
  title: "Nada solicitado",
  text: "Agrega los documentos que pide la academia y aparecerán aquí.",
};
export const CONFIGURE = "Configurar documentos";
export const RETIRED_NOTE = "Está retirada: sus documentos se eliminaron. Si vuelve, los puede subir de nuevo.";
export const OUT_NOTE = "Está de baja: sus documentos se conservan, y los puedes ver o eliminar.";

export function PersonDocuments({
  audience,
  personId,
  out,
  items,
  deleteDocument,
  deleteAll,
}: {
  audience: Audience;
  personId: string;
  /** Retired athlete, or coach who was taken out. */
  out: boolean;
  items: readonly ChecklistItem[];
  deleteDocument: DeleteDocumentAction;
  deleteAll: (typed: string) => Promise<DeleteManyResult>;
}) {
  const sectionRef = useRef<HTMLDivElement>(null);
  const delivered = items.filter(({ document }) => document);
  if (out && !delivered.length) {
    return audience === "athlete" ? (
      <p role="note" className={cn(note, "m-0")}>
        {RETIRED_NOTE}
      </p>
    ) : null;
  }
  const shown = out ? delivered : items;
  return (
    <div ref={sectionRef} tabIndex={-1} className="flex flex-col gap-4 outline-none">
      {out ? (
        <p role="note" className={cn(note, "m-0")}>
          {OUT_NOTE}
        </p>
      ) : items.some(({ requested }) => requested) ? (
        <p className={cn(pageSubtitle, "mt-0")}>{progressText(items, "third")}</p>
      ) : null}
      <DocumentChecklist
        items={shown}
        empty={{
          ...EMPTY,
          action: (
            <Link
              href={documentFiltersHref(parseDocumentFilters({}), { audience })}
              className={cn(secondaryButton, "w-full md:w-auto")}
            >
              {CONFIGURE}
            </Link>
          ),
        }}
        uploadPath={out ? null : personUploadPath(audience, personId)}
        deleteDocument={deleteDocument}
      />
      {delivered.length > 1 ? (
        <div className="flex">
          <DeleteAll
            label="Eliminar todos"
            text={`Se eliminarán ${documentCount(delivered.length)} de ${audience === "athlete" ? "esta deportista" : "este entrenador"}. No se puede deshacer.`}
            action={deleteAll}
            focusAfter={sectionRef}
          />
        </div>
      ) : null}
    </div>
  );
}
