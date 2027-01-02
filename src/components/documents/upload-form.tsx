"use client";

import { cn } from "cn";
import { FileIcon, UploadIcon, XIcon } from "lucide-react";
import Link from "@/components/navigation/app-link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";

import { BusyButton, FormActions, ServerAlert } from "@/components/admin/athletes/form-parts";
import { fieldError, iconButton, secondaryButton, sectionCard } from "@/components/admin/athletes/styles";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { FreshOnVisit } from "@/components/fresh-on-visit";
import { dropzone, fileChip, rowMeta, rowTitle } from "@/components/payments/styles";
import { ProgressBar } from "@/components/progress-bar";
import {
  DOCUMENT_ACCEPT,
  DOCUMENT_MESSAGES,
  type DeliveredDocument,
  type SaveDocumentAction,
  documentMeta,
  documentTypeError,
  sizeText,
} from "@/lib/documents/document";
import { fileSizeError } from "@/lib/payments/files";

import { type UploadParts, useDocumentUpload } from "./use-document-upload";

/*
 * "Deportista · movil|tablet|escritorio · documentos subir / documentos error / documento
 * reemplazar" (brief 4.6), also for a coach and for the admin: the file of one requested document
 * (ADR-0033, L88). When it already has one, it asks before replacing it, and the previous file only
 * goes once the new one is saved.
 */

export const UPLOADED = "Documento subido";
export const REPLACED = "Documento reemplazado";
export const REPLACE_TITLE = "¿Reemplazar documento?";
export const replaceText = (name: string) =>
  `Ya hay un archivo de «${name}». Si continúas, el anterior se reemplaza y no se puede recuperar.`;
export const CURRENT = "Archivo actual";

type UploadFormProps = UploadParts & {
  ownerId: string;
  request: { id: string; name: string };
  /** The file it already has: it is replaced. */
  current: DeliveredDocument | null;
  maxBytes: number;
  action: SaveDocumentAction;
  /** The list, where she goes when it ends or when she cancels. */
  backHref: string;
};

export function UploadForm(props: UploadFormProps) {
  return (
    <FreshOnVisit>
      <UploadFields {...props} />
    </FreshOnVisit>
  );
}

const STAGE_TEXT = { idle: "", preparing: "Preparando la foto…", uploading: "Subiendo…", saving: "Guardando…" } as const;

function UploadFields({ ownerId, request, current, maxBytes, action, backHref, ...parts }: UploadFormProps) {
  const router = useRouter();
  const ids = { title: useId(), file: useId(), fileError: useId() };
  const [file, setFile] = useState<File | null>(null);
  const [fileProblem, setFileProblem] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const { stage, send } = useDocumentUpload({ ownerId, requestId: request.id, maxBytes, action, ...parts });
  const busy = stage.name !== "idle";

  function choose(chosen: File | undefined) {
    if (!chosen) return;
    // A photo is measured once resized: a large one of a phone fits then.
    const found =
      documentTypeError(chosen.type) ??
      (chosen.type === "application/pdf" ? fileSizeError(chosen.size, maxBytes) : null);
    setProblem(null);
    setFileProblem(found);
    setFile(found ? null : chosen);
  }

  async function deliver(replace: boolean) {
    if (!file) return;
    setProblem(null);
    const outcome = await send(file, replace);
    if (outcome === "left") return;
    if (outcome === "exists") return setAsking(true);
    if (outcome !== "saved") return setProblem(outcome.problem);
    toast.success(replace ? REPLACED : UPLOADED);
    router.push(backHref);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!file) {
      setFileProblem((now) => now ?? DOCUMENT_MESSAGES.fileRequired);
      return fileRef.current?.focus();
    }
    if (current) return setAsking(true);
    void deliver(false);
  }

  return (
    <form noValidate onSubmit={submit} aria-labelledby={ids.title} className="flex flex-col gap-6">
      <ServerAlert message={problem} />
      <section className={cn(sectionCard, "flex flex-col gap-6")} aria-labelledby={ids.title}>
        <div className="flex flex-col gap-1">
          <h2 id={ids.title} className="m-0 text-lg leading-[1.3] font-bold break-words">
            {request.name}
          </h2>
          {current ? (
            <p className={rowMeta}>
              {CURRENT}: {documentMeta(current)}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-3">
          <label htmlFor={ids.file} className={cn(dropzone, busy && "cursor-default opacity-70")}>
            <UploadIcon aria-hidden="true" className="size-6 text-accent" />
            <span className={rowTitle}>Elige un PDF o una foto</span>
            <span className={rowMeta}>Máximo {sizeText(maxBytes)}</span>
            <input
              ref={fileRef}
              id={ids.file}
              type="file"
              accept={DOCUMENT_ACCEPT.join(",")}
              className="sr-only"
              disabled={busy}
              aria-required="true"
              aria-invalid={fileProblem ? true : undefined}
              aria-describedby={fileProblem ? ids.fileError : undefined}
              onChange={(event) => {
                choose(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
          {fileProblem ? (
            <p id={ids.fileError} role="alert" className={fieldError}>
              {fileProblem}
            </p>
          ) : null}
          {file ? (
            <div className={cn(fileChip, "flex-wrap")}>
              <FileIcon aria-hidden="true" className="size-6 shrink-0 text-accent" />
              <div className="min-w-0 flex-1">
                <p className={cn(rowTitle, "truncate")}>{file.name}</p>
                <p className={rowMeta}>{sizeText(file.size)}</p>
              </div>
              {busy ? null : (
                <button type="button" aria-label={`Quitar ${file.name}`} className={iconButton} onClick={() => setFile(null)}>
                  <XIcon aria-hidden="true" className="size-4.5" />
                </button>
              )}
              {stage.name === "uploading" ? (
                <div className="flex w-full flex-col gap-2">
                  <p aria-hidden="true" className={cn(rowMeta, "flex justify-between")}>
                    <span>{STAGE_TEXT.uploading}</span>
                    <span>{stage.percent} %</span>
                  </p>
                  <ProgressBar value={stage.percent} label="Subida del documento" />
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>
      <p role="status" className="sr-only">
        {STAGE_TEXT[stage.name]}
      </p>
      <FormActions>
        <BusyButton ref={submitRef} pending={busy}>
          {busy ? STAGE_TEXT[stage.name] : problem ? "Reintentar" : "Subir documento"}
        </BusyButton>
        <Link href={backHref} className={cn(secondaryButton, "w-full md:w-auto")}>
          Cancelar
        </Link>
      </FormActions>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={REPLACE_TITLE}
        text={replaceText(request.name)}
        confirm="Reemplazar documento"
        onConfirm={() => {
          setAsking(false);
          void deliver(true);
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          submitRef.current?.focus();
        }}
      />
    </form>
  );
}
