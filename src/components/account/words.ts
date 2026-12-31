import type { DataStep } from "@/lib/onboarding/schema";

/* Words that the screen and the forms of "Mi cuenta" share. */

export const SECTION_TITLE: Record<DataStep, string> = {
  identidad: "Identidad",
  contacto: "Contacto",
  acudiente: "Acudiente",
  emergencia: "Contacto de emergencia",
  salud: "Salud (opcional)",
};

/** Brief 4.5: the birth date does not match the mark of minor. */
export const REVIEW_NOTE = "La academia revisará este cambio.";

export const STAFF_TITLE = "Datos personales";
export const NO_PHONE = "Sin celular";
