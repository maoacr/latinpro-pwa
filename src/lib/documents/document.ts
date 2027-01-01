import { bogotaDate } from "@/lib/attendance/dates";

/*
 * Rules of the documents shared by the browser and the server (ADR-0014, ADR-0033, L88): the
 * academy requests a list of them to its athletes and another one to its coaches, and each person
 * delivers one PDF, or one photo of a paper, for each. Uploading it again replaces it.
 */

/** Whom a list of documents is asked of. */
export const AUDIENCES = ["athlete", "coach"] as const;
export type Audience = (typeof AUDIENCES)[number];

/** Where the browser leaves a file: nobody reads there. */
export const INBOX_BUCKET = "document-inbox";
/** Where the server keeps it once checked and made lighter. */
export const DOCUMENTS_BUCKET = "documents";

export const DOCUMENT_NAME_MAX = 80;

/** Formats offered in the file picker; iPhone converts its HEIC photos to JPEG for them. */
export const DOCUMENT_ACCEPT = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const;

/** Word that confirms the deletions of many documents at once (ADR-0033). */
export const DELETE_WORD = "ELIMINAR";

export type DeliveredDocument = {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  /** Uploaded by the academy, not by its owner. */
  byAcademy: boolean;
};

/** A document of the list of a person: delivered, or pending while there is no file. */
export type ChecklistItem = {
  requestId: string;
  name: string;
  /** False when it is no longer asked: it only shows because its file is still there. */
  requested: boolean;
  document: DeliveredDocument | null;
};

export type SaveDocumentInput = {
  /** Object of the inbox: {owner_id}/{uuid}.{extension}. */
  inboxPath: string;
  requestId: string;
  /** She confirmed that it takes the place of the file it already has. */
  replace: boolean;
};
export type SaveDocumentResult = {
  status: "saved" | "exists" | "invalid" | "too-large" | "not-requested" | "not-found" | "forbidden" | "error";
};
export type SaveDocumentAction = (input: SaveDocumentInput) => Promise<SaveDocumentResult>;

export type DeleteDocumentResult = { status: "deleted" | "forbidden" | "error" };
export type DeleteDocumentAction = (documentId: string) => Promise<DeleteDocumentResult>;

export type DeleteManyResult = { status: "deleted"; count: number } | { status: "changed" | "forbidden" | "error" };

export const DOCUMENT_MESSAGES = {
  nameRequired: "Escribe el nombre del documento.",
  nameLong: `El nombre puede tener máximo ${DOCUMENT_NAME_MAX} caracteres.`,
  fileRequired: "Elige el PDF o la foto.",
  type: "Elige un PDF, o una foto en JPG o PNG.",
  unreadable: "No pudimos leer la foto. Elige otra.",
} as const;

/** The name of a requested document as it is saved: without spaces at the ends or repeated. */
export const cleanName = (name: string) => name.trim().replace(/\s+/g, " ");

export function nameError(name: string): string | null {
  const clean = cleanName(name);
  if (!clean) return DOCUMENT_MESSAGES.nameRequired;
  // Characters as the database counts them, not the halves of an emoji.
  return [...clean].length > DOCUMENT_NAME_MAX ? DOCUMENT_MESSAGES.nameLong : null;
}

export function documentTypeError(type: string): string | null {
  return (DOCUMENT_ACCEPT as readonly string[]).includes(type) ? null : DOCUMENT_MESSAGES.type;
}

const EXTENSIONS: Record<string, string> = { "application/pdf": "pdf", "image/webp": "webp", "image/jpeg": "jpg" };

export const objectName = (ownerId: string, type: string, unique: string) =>
  `${ownerId}/${unique}.${EXTENSIONS[type] ?? "bin"}`;

const OBJECT_FILE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(pdf|webp|jpg)$/;

/** A file directly in the folder of its owner, with the name this app gives (no traversal). */
export function isObjectOf(ownerId: string, path: string): boolean {
  return path.startsWith(`${ownerId}/`) && OBJECT_FILE.test(path.slice(ownerId.length + 1));
}

const mega = (bytes: number, digits: number) =>
  (bytes / (1024 * 1024)).toLocaleString("es-CO", { maximumFractionDigits: digits });

/** "420 KB", "1,2 MB". */
export function sizeText(bytes: number): string {
  if (bytes >= 1024 * 1024 * 0.95) return `${mega(bytes, 1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString("es-CO")} KB`;
}

const DAY = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** "30 dic 2026" in Bogotá. */
export function uploadDay(iso: string): string {
  const day = new Date(`${bogotaDate(new Date(iso))}T12:00:00Z`);
  return DAY.format(day).replace(/\./g, "").replace(/ de /g, " ");
}

/** "PDF · 420 KB · 30 dic 2026". */
export function documentMeta(document: Pick<DeliveredDocument, "mimeType" | "sizeBytes" | "uploadedAt">): string {
  const kind = document.mimeType === "application/pdf" ? "PDF" : "Foto";
  return [kind, sizeText(document.sizeBytes), uploadDay(document.uploadedAt)].join(" · ");
}

const plural = (count: number, one: string, many: string) => `${count.toLocaleString("es-CO")} ${count === 1 ? one : many}`;

export const documentCount = (count: number) => plural(count, "documento", "documentos");
export const peopleCount = (count: number, audience: Audience) =>
  audience === "athlete" ? plural(count, "deportista", "deportistas") : plural(count, "entrenador", "entrenadores");

/** How a person is doing with everything that is asked of her, documents or not. */
export type Progress = { asked: number; pending: number };

/** `permission`: whether the one of photos and videos is pending (ADR-0040); null when it is not asked. */
export function progressOf(items: readonly ChecklistItem[], permission: boolean | null = null): Progress {
  const asked = items.filter(({ requested }) => requested);
  return {
    asked: asked.length + (permission === null ? 0 : 1),
    pending: asked.filter(({ document }) => !document).length + (permission ? 1 : 0),
  };
}

/** "Te faltan 2 de 5 documentos.", or "Le faltan…" when somebody else reads it. */
export function progressText({ asked, pending }: Progress, person: "second" | "third" = "second"): string {
  const second = person === "second";
  if (!pending) return `No ${second ? "tienes" : "tiene"} documentos pendientes.`;
  // "1 de 1" says the same twice.
  if (asked === 1) return `${second ? "Te" : "Le"} falta 1 documento.`;
  return `${second ? "Te" : "Le"} ${pending === 1 ? "falta" : "faltan"} ${pending} de ${documentCount(asked)}.`;
}
