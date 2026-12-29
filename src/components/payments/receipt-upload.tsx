"use client";

import { FileIcon, Loader2Icon, UploadIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";

import { receiptObjectName, receiptTypeError } from "@/lib/payments/athlete";
import { compressImage } from "@/lib/payments/compress";
import { fileSizeError } from "@/lib/payments/files";
import { formatCop } from "@/lib/plans/plan-choice";
import { createClient } from "@/lib/supabase/client";

import {
  fieldControl,
  fieldError,
  fieldLabel,
  optionalTag,
  primaryButton,
  readOnlyControl,
} from "../onboarding/styles";
import { dropzone, fileChip, rowMeta, rowTitle, sectionCard } from "./styles";

/*
 * "Deportista · movil · pagos subir comprobante" (S3; ADR-0012, ADR-0014, L60): the
 * receipt (JPG, PNG or PDF up to the receipt_max_bytes setting; images compressed to
 * WebP in the browser), the amount loaded by the club, and the optional payment date and
 * transfer reference. The file goes to receipts/{her id}/… and then
 * submit_payment_receipt() moves the payment to "Por confirmar".
 */

export const RECEIPT_REQUIRED = "Elige la imagen o el PDF del comprobante.";
export const RECEIPT_SUBMIT_ERROR = "No pudimos enviar el comprobante. Inténtalo de nuevo.";
export const RECEIPT_INVALID = "El comprobante no es válido. Revisa el archivo y la fecha.";
export const RECEIPT_FUTURE_DATE = "La fecha del pago no puede ser posterior a hoy.";

export type SubmitReceiptInput = { period: string; path: string; paidOn: string | null; reference: string | null };
export type SubmitReceiptResult = { status: "submitted" | "invalid" | "error" };

export type ReceiptUploadProps = {
  userId: string;
  /** Charge month, YYYY-MM-01. */
  period: string;
  amountCop: number;
  maxBytes: number;
  /** Bogotá date YYYY-MM-DD: the latest payment date she can give. */
  today: string;
  submitAction: (input: SubmitReceiptInput) => Promise<SubmitReceiptResult>;
  /** Removes an uploaded file that no payment references (the submission never answered). */
  discardAction?: (path: string) => Promise<void>;
  upload?: (path: string, file: Blob, type: string) => Promise<"ok" | "error">;
  compress?: (file: Blob) => Promise<Blob>;
  onSubmitted?: () => void;
};

async function uploadToReceipts(path: string, file: Blob, type: string): Promise<"ok" | "error"> {
  const { error } = await createClient().storage.from("receipts").upload(path, file, { contentType: type, upsert: false });
  if (error) console.error(`receipts upload: ${error.name}`);
  return error ? "error" : "ok";
}

function sizeLabel(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  if (mb >= 0.1) return `${mb.toLocaleString("es-CO", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;
  return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString("es-CO")} KB`;
}

const maxLabel = (bytes: number) =>
  `${(bytes / (1024 * 1024)).toLocaleString("es-CO", { maximumFractionDigits: 1 })} MB`;

export function ReceiptUpload(props: ReceiptUploadProps) {
  const router = useRouter();
  const ids = { file: useId(), amount: useId(), date: useId(), reference: useId(), error: useId() };
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paidOn, setPaidOn] = useState("");
  const [reference, setReference] = useState("");
  const [sending, setSending] = useState(false);

  function choose(chosen: File | undefined) {
    if (!chosen) return;
    // Images are checked against the limit after compression (send), so a large phone
    // photo that fits once compressed is accepted; PDFs are uploaded as they are.
    const problem =
      receiptTypeError(chosen.type) ??
      (chosen.type === "application/pdf" ? fileSizeError(chosen.size, props.maxBytes) : null);
    setError(problem);
    setFile(problem ? null : chosen);
  }

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (sending) return;
    if (!file) {
      setError(error ?? RECEIPT_REQUIRED);
      return;
    }
    if (paidOn && paidOn > props.today) {
      setError(RECEIPT_FUTURE_DATE);
      return;
    }
    setSending(true);
    setError(null);
    let uploaded: string | null = null;
    try {
      const isImage = file.type !== "application/pdf";
      const body = isImage ? await (props.compress ?? compressImage)(file) : file;
      const type = isImage ? body.type : file.type;
      const sizeProblem = fileSizeError(body.size, props.maxBytes);
      if (sizeProblem) {
        setError(sizeProblem);
        return;
      }
      const path = receiptObjectName(props.userId, props.period, type, crypto.randomUUID());
      if ((await (props.upload ?? uploadToReceipts)(path, body, type)) === "error") {
        setError(RECEIPT_SUBMIT_ERROR);
        return;
      }
      uploaded = path;
      // On a "invalid" or "error" answer the server action already removed the file.
      const result = await props.submitAction({
        period: props.period,
        path,
        paidOn: paidOn || null,
        reference: reference.trim() || null,
      });
      if (result.status !== "submitted") {
        setError(result.status === "invalid" ? RECEIPT_INVALID : RECEIPT_SUBMIT_ERROR);
        return;
      }
      if (props.onSubmitted) props.onSubmitted();
      else {
        router.push(`/deportista/pagos/${props.period.slice(0, 7)}`);
        router.refresh();
      }
    } catch (caught) {
      console.error(`receipt: ${caught instanceof Error ? caught.name : "unknown error"}`);
      setError(RECEIPT_SUBMIT_ERROR);
      // The submission never answered: ask the server to remove the file unless a payment
      // already references it (best effort; a lost response after success keeps it).
      if (uploaded && props.discardAction) await props.discardAction(uploaded).catch(() => undefined);
    } finally {
      setSending(false);
    }
  }

  return (
    <form noValidate onSubmit={send} className="flex flex-col gap-4">
      <div className={sectionCard}>
        <label htmlFor={ids.file} className={dropzone}>
          <UploadIcon aria-hidden="true" className="size-6 text-accent" />
          <span className={rowTitle}>Toca para elegir la imagen o el PDF</span>
          <span className={rowMeta}>JPG, PNG o PDF · máximo {maxLabel(props.maxBytes)}</span>
          <input
            id={ids.file}
            type="file"
            accept="image/jpeg,image/png,application/pdf"
            className="sr-only"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? ids.error : undefined}
            onChange={(event) => {
              choose(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </label>

        {file && (
          <div className={fileChip}>
            <FileIcon aria-hidden="true" className="size-6 shrink-0 text-accent" />
            <div className="min-w-0 flex-1">
              <p className={`${rowTitle} truncate`}>{file.name}</p>
              <p className={rowMeta}>{sizeLabel(file.size)}</p>
            </div>
            <button
              type="button"
              aria-label={`Quitar ${file.name}`}
              className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-primary-foreground/20 bg-primary-foreground/6 p-0 text-foreground outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid"
              onClick={() => setFile(null)}
            >
              <XIcon aria-hidden="true" className="size-4.5" />
            </button>
          </div>
        )}

        {error && (
          <p id={ids.error} role="alert" className={fieldError}>
            {error}
          </p>
        )}

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={ids.amount} className={fieldLabel}>
              Monto a pagar
            </label>
            <span className={optionalTag}>Cargado por el club</span>
          </div>
          <input id={ids.amount} readOnly value={formatCop(props.amountCop)} className={readOnlyControl} />
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={ids.date} className={fieldLabel}>
              Fecha del pago
            </label>
            <span className={optionalTag}>Opcional</span>
          </div>
          <input
            id={ids.date}
            type="date"
            max={props.today}
            value={paidOn}
            onChange={(event) => setPaidOn(event.target.value)}
            className={fieldControl}
          />
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={ids.reference} className={fieldLabel}>
              Referencia de la transferencia
            </label>
            <span className={optionalTag}>Opcional</span>
          </div>
          <input
            id={ids.reference}
            type="text"
            maxLength={100}
            placeholder="Opcional"
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            className={fieldControl}
          />
        </div>
      </div>

      <button type="submit" className={primaryButton} disabled={sending} aria-busy={sending || undefined}>
        {sending && <Loader2Icon aria-hidden="true" className="size-5 animate-spin motion-reduce:animate-none" />}
        Enviar comprobante
      </button>
    </form>
  );
}
