"use client";

import { cn } from "cn";
import Link from "@/components/navigation/app-link";
import { useRef } from "react";

import { note, pageSubtitle, secondaryButton } from "@/components/admin/athletes/styles";
import {
  type Audience,
  type ChecklistItem,
  type DeleteDocumentAction,
  type DeleteManyResult,
  documentCount,
  progressOf,
  progressText,
} from "@/lib/documents/document";
import { documentFiltersHref, parseDocumentFilters } from "@/lib/documents/filters";
import { personUploadPath } from "@/lib/documents/paths";
import { type ImageStatus, permissionPending } from "@/lib/image-use/answer";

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
  permission = null,
  deleteDocument,
  deleteAll,
}: {
  audience: Audience;
  personId: string;
  /** Retired athlete, or coach who was taken out. */
  out: boolean;
  items: readonly ChecklistItem[];
  /** Of an athlete: her permission of photos and videos (ADR-0040). */
  permission?: ImageStatus | null;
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
  const progress = progressOf(items, permissionPending(permission));
  return (
    <div ref={sectionRef} tabIndex={-1} className="flex flex-col gap-stack outline-none">
      {out ? (
        <p role="note" className={cn(note, "m-0")}>
          {OUT_NOTE}
        </p>
      ) : progress.asked ? (
        <p className={cn(pageSubtitle, "mt-0")}>{progressText(progress, "third")}</p>
      ) : null}
      <DocumentChecklist
        items={shown}
        permission={permission && !out ? { status: permission, audience: "admin", athleteId: personId } : null}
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
