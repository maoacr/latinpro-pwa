"use client";

import { cn } from "cn";
import { RefreshCwIcon, Trash2Icon, UploadIcon } from "lucide-react";
import Link from "@/components/navigation/app-link";
import { useRef } from "react";
import { toast } from "sonner";

import { pageSubtitle, pageTitle, sectionCard } from "@/components/admin/athletes/styles";
import { ConfirmDelete } from "@/components/confirm-delete";
import { badgeTones } from "@/components/payments/styles";
import type { ChecklistItem, DeleteDocumentAction } from "@/lib/documents/document";
import { uploadHref } from "@/lib/documents/paths";

import { DocumentMeta, OpenDocument } from "./document-row";
import { type PermissionItem, PermissionRow } from "./permission-row";
import {
  deleteAction,
  documentActions,
  documentRow,
  documentText,
  replaceAction,
  rowName,
  uploadAction,
} from "./styles";

/*
 * "Deportista · movil|tablet|escritorio · documentos / documentos vacio / documento eliminar", the
 * same list for a coach, and the one of a person that the admin opens (brief 4.6 and 6.2): what the
 * academy requests, pending or delivered (ADR-0033, L88). Each document has room for one file.
 */

export const DELETED = "Documento eliminado";
export const DELETE_ERROR = "No pudimos eliminar el documento. Inténtalo de nuevo.";
export const PENDING = "Pendiente";
export const DELIVERED = "Entregado";
export const NO_LONGER_ASKED = "Ya no se pide";

function State({ requested, document }: ChecklistItem) {
  if (!requested) return <span className={badgeTones.neutral}>{NO_LONGER_ASKED}</span>;
  return document ? (
    <span className={badgeTones.info}>{DELIVERED}</span>
  ) : (
    <span className={badgeTones.award}>{PENDING}</span>
  );
}

function ItemRow({
  item,
  uploadPath,
  remove,
  listRef,
}: {
  item: ChecklistItem;
  uploadPath: string | null;
  remove: (documentId: string) => Promise<string | null>;
  listRef: React.RefObject<HTMLElement | null>;
}) {
  const { requestId, name, requested, document } = item;
  const upload = requested && uploadPath ? uploadHref(uploadPath, requestId) : null;
  return (
    <li className={documentRow}>
      <div className={documentText}>
        <p className={cn(rowName, "break-words")}>{name}</p>
        {document ? <DocumentMeta document={document} /> : null}
        <p className="m-0 mt-1 flex">
          <State {...item} />
        </p>
      </div>
      {document ? (
        <div className={documentActions}>
          <OpenDocument document={document} />
          {upload ? (
            <Link href={upload} aria-label={`Reemplazar ${name}`} className={replaceAction}>
              <RefreshCwIcon aria-hidden="true" className="size-4.5" />
            </Link>
          ) : null}
          <ConfirmDelete
            trigger={
              <button type="button" aria-label={`Eliminar ${name}`} className={deleteAction}>
                <Trash2Icon aria-hidden="true" className="size-4.5" />
              </button>
            }
            title="¿Eliminar documento?"
            text={`Se eliminará el archivo de «${name}». No se puede deshacer.`}
            confirm="Eliminar documento"
            run={() => remove(document.id)}
            focusAfter={listRef}
          />
        </div>
      ) : upload ? (
        <div className={documentActions}>
          <Link href={upload} aria-label={`Subir ${name}`} className={uploadAction}>
            <UploadIcon aria-hidden="true" className="size-4.5" />
            Subir
          </Link>
        </div>
      ) : null}
    </li>
  );
}

export function DocumentChecklist({
  items,
  empty,
  uploadPath,
  deleteDocument,
  permission = null,
}: {
  items: readonly ChecklistItem[];
  /** An athlete's permission of photos and videos, first in the list. */
  permission?: PermissionItem | null;
  /** What to say when nothing is requested. */
  empty: { title: string; text: string; action?: React.ReactNode };
  /** Null when the person is out and delivers nothing. */
  uploadPath: string | null;
  deleteDocument: DeleteDocumentAction;
}) {
  const listRef = useRef<HTMLElement>(null);

  async function remove(documentId: string): Promise<string | null> {
    const result = await deleteDocument(documentId).catch(() => ({ status: "error" as const }));
    if (result.status !== "deleted") return DELETE_ERROR;
    toast.success(DELETED);
    return null;
  }

  return (
    <section ref={listRef} tabIndex={-1} aria-label="Documentos" className={cn(sectionCard, "outline-none")}>
      {items.length || permission ? (
        <ul className="m-0 list-none p-0">
          {permission ? <PermissionRow {...permission} /> : null}
          {items.map((item) => (
            <ItemRow key={item.requestId} item={item} uploadPath={uploadPath} remove={remove} listRef={listRef} />
          ))}
        </ul>
      ) : (
        <div className="flex flex-col items-center gap-4 py-4 text-center">
          <div>
            <h2 className={cn(pageTitle, "md:text-[1.75rem]")}>{empty.title}</h2>
            <p className={pageSubtitle}>{empty.text}</p>
          </div>
          {empty.action}
        </div>
      )}
    </section>
  );
}
