"use client";

import { useEffect, useRef, useState } from "react";

import {
  DOCUMENT_MESSAGES,
  type SaveDocumentAction,
  type SaveDocumentResult,
  objectName,
} from "@/lib/documents/document";
import { type Upload, uploadToInbox } from "@/lib/documents/upload";
import { compressImage } from "@/lib/payments/compress";
import { fileSizeError } from "@/lib/payments/files";

/*
 * The way of a file from the form to the documents of a person: a photo is resized in the
 * browser, the file goes to the inbox with its progress, and the server checks it, makes it
 * lighter and keeps it (ADR-0014). Leaving the screen stops the upload.
 */

export type UploadStage = { name: "idle" | "preparing" | "saving" } | { name: "uploading"; percent: number };
export type UploadOutcome = "saved" | "exists" | "left" | { problem: string };

export const UPLOAD_ERROR = "No se pudo subir el documento. Revisa tu conexión y vuelve a intentarlo. Tu archivo no se perdió.";

const PROBLEMS: Record<Exclude<SaveDocumentResult["status"], "saved" | "exists">, string> = {
  invalid: "El archivo no es un PDF ni una foto que podamos abrir. Elige otro.",
  "too-large": "El archivo pesa más de lo permitido. Elige uno más liviano.",
  "not-requested": "La academia ya no pide este documento. Vuelve a la lista para ver los pendientes.",
  "not-found": "Esta cuenta está de baja y no puede entregar documentos.",
  forbidden: "No tienes permiso para subir documentos.",
  error: UPLOAD_ERROR,
};

export type UploadParts = { upload?: Upload; compress?: (file: Blob) => Promise<Blob> };

export function useDocumentUpload({
  ownerId,
  requestId,
  maxBytes,
  action,
  upload = uploadToInbox,
  compress = compressImage,
}: { ownerId: string; requestId: string; maxBytes: number; action: SaveDocumentAction } & UploadParts) {
  const [stage, setStage] = useState<UploadStage>({ name: "idle" });
  const current = useRef<AbortController | null>(null);
  useEffect(() => () => current.current?.abort(), []);

  async function deliver(file: File, replace: boolean, signal: AbortSignal): Promise<UploadOutcome> {
    let body: Blob = file;
    if (file.type !== "application/pdf") {
      setStage({ name: "preparing" });
      try {
        body = await compress(file);
      } catch {
        return { problem: DOCUMENT_MESSAGES.unreadable };
      }
    }
    const tooLarge = fileSizeError(body.size, maxBytes);
    if (tooLarge) return { problem: tooLarge };

    setStage({ name: "uploading", percent: 0 });
    const inboxPath = objectName(ownerId, body.type, crypto.randomUUID());
    const uploaded = await upload(inboxPath, body, {
      onProgress: (percent) => setStage({ name: "uploading", percent }),
      signal,
    });
    if (signal.aborted) return "left";
    if (uploaded === "error") return { problem: UPLOAD_ERROR };

    setStage({ name: "saving" });
    const { status } = await action({ inboxPath, requestId, replace });
    return status === "saved" || status === "exists" ? status : { problem: PROBLEMS[status] };
  }

  async function send(file: File, replace: boolean): Promise<UploadOutcome> {
    const controller = new AbortController();
    current.current = controller;
    const outcome = await deliver(file, replace, controller.signal).catch(() => ({ problem: UPLOAD_ERROR }));
    // Somebody who left does not come back to this screen because an old upload ended.
    if (controller.signal.aborted) return "left";
    setStage({ name: "idle" });
    return outcome;
  }

  return { stage, send };
}
