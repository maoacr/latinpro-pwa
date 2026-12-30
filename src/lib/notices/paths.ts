import { type AppRole, ROLE_HOME } from "@/lib/auth/roles";

/* Addresses of the notices (ADR-0039), on their own so the shell does not load the rest. */

export const NOTICES_PATH: Record<AppRole, string> = {
  admin: `${ROLE_HOME.admin}/notificaciones`,
  coach: `${ROLE_HOME.coach}/notificaciones`,
  athlete: `${ROLE_HOME.athlete}/notificaciones`,
};

/** History of the reminders sent, for the admin (ADR-0036). */
export const REMINDERS_PATH = "/admin/configuracion/recordatorios";

/** Where the database asks the app to send what is waiting. */
export const SENDER_PATH = "/api/avisos";
