import type { AppRole } from "@/lib/auth/roles";

/** What each role is told about on the phone. */
const SUBJECT: Record<AppRole, string> = {
  athlete: "tus clases y pagos",
  coach: "tus clases",
  admin: "los comprobantes por revisar",
};

/** Note of the "notificaciones" artboards. */
export const turnOnText = (role: AppRole) => `Activa las notificaciones para recibir avisos de ${SUBJECT[role]}.`;
export const turnedOnText = (role: AppRole) => `Te avisaremos de ${SUBJECT[role]}.`;

export const TURN_ON_ERROR = "No pudimos activar las notificaciones. Inténtalo de nuevo.";
export const TURN_OFF_ERROR = "No pudimos desactivar las notificaciones. Inténtalo de nuevo.";
