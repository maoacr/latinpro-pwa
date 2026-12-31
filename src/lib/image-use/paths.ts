/* Addresses of the permission of photos and videos (ADR-0040), without what the screens need. */

/** Where the athlete signs, answers and withdraws: one place, in "Documentos". */
export const ATHLETE_IMAGE_PATH = "/deportista/documentos/fotos-y-videos";

/** The record of a signature, for herself or an admin. */
export const imageRecordPath = (id: number) => `/api/permiso-fotos/${id}`;
