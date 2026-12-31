import type { Audience } from "./document";

/* Addresses of the documents, on their own so the shell does not load the rest. */

/** The documents of whoever is signed in. */
export const OWN_DOCUMENTS_PATH: Record<Audience, string> = {
  athlete: "/deportista/documentos",
  coach: "/entrenador/documentos",
};
export const ADMIN_DOCUMENTS_PATH = "/admin/documentos";

const ADMIN_PERSON: Record<Audience, string> = { athlete: "/admin/deportistas", coach: "/admin/entrenadores" };

/** Where the admin sees the documents of a person. */
export const personDocumentsPath = (audience: Audience, id: string) =>
  `${ADMIN_PERSON[audience]}/${id}${audience === "athlete" ? "?tab=documentos" : "#documentos"}`;

/** Where the screens "Subir documento" of a person start: each requested document has its own. */
export const personUploadPath = (audience: Audience, id: string) => `${ADMIN_PERSON[audience]}/${id}/documentos/subir`;
export const ownUploadPath = (audience: Audience) => `${OWN_DOCUMENTS_PATH[audience]}/subir`;

export const uploadHref = (uploadPath: string, requestId: string) => `${uploadPath}/${requestId}`;

/** Opens the file for whoever may read it: its owner, an admin or, for an athlete, her coach. */
export const documentFilePath = (documentId: string) => `/api/documentos/${documentId}`;
