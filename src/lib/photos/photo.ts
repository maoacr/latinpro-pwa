/*
 * Rules of a profile photo shared by the browser and the server (ADR-0014, ADR-0022): the
 * photo is optional and private. The chosen file is cropped and re-encoded in the
 * browser; what reaches the server is a small square WebP or JPEG.
 */

export const PHOTOS_BUCKET = "profile-photos";

/** Limit of the uploaded photo: the bucket enforces the same one. */
export const PHOTO_MAX_BYTES = 512 * 1024;

/** Limit of the file chosen on the device, before it is cropped. */
export const PHOTO_SOURCE_MAX_BYTES = 20 * 1024 * 1024;

/** Formats offered in the file picker; iPhone converts its HEIC photos to JPEG for them. */
export const PHOTO_SOURCE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/** Name of the file in the form data of the actions. */
export const PHOTO_FIELD = "photo";

export const PHOTO_MESSAGES = {
  type: "Elige una imagen JPG, PNG o WebP.",
  unreadable: "No pudimos leer la foto. Elige otra imagen.",
  invalid: "La foto no es válida. Elige otra imagen.",
  forbidden: "No tienes permiso para cambiar esta foto.",
  saveError: "No pudimos guardar la foto. Inténtalo de nuevo.",
  removeError: "No pudimos quitar la foto. Inténtalo de nuevo.",
} as const;

export type PhotoResult = { status: "saved" | "invalid" | "forbidden" | "error" };
export type SavePhotoAction = (data: FormData) => Promise<PhotoResult>;
export type RemovePhotoAction = () => Promise<PhotoResult>;

export function photoTypeError(type: string): string | null {
  return (PHOTO_SOURCE_TYPES as readonly string[]).includes(type) ? null : PHOTO_MESSAGES.type;
}

export function photoFormData(photo: Blob): FormData {
  const data = new FormData();
  data.set(PHOTO_FIELD, photo);
  return data;
}

/** "SR": first letters of the first name and the first surname. */
export function initialsOf(firstName: string, firstSurname: string): string {
  return `${firstName.trim().charAt(0)}${firstSurname.trim().charAt(0)}`.toLocaleUpperCase("es-CO");
}
