import type { AppRole } from "@/lib/auth/roles";
import { ROLE_HOME } from "@/lib/auth/roles";

import type { IconName } from "./icons";

/**
 * Navigation of each role, from the Claude Design artboards "Estructura movil admin |
 * deportista | entrenador", "Estructura tablet admin" and "Estructura escritorio admin",
 * with the business rules of ADR-0031/ADR-0036: Torneos is "Próximamente" and coaches
 * have no Pagos.
 *
 * - `href`: only set when the destination exists. Items without it are shown as in the
 *   design but are not links yet (their screens come in later tasks).
 * - `show`: "compact" = mobile bar and tablet rail only (admin "Más");
 *   "wide" = desktop sidebar only (admin items that live under "Más" on mobile).
 */
export type NavItem = {
  label: string;
  icon: IconName;
  href?: string;
  soon?: boolean;
  show?: "all" | "compact" | "wide";
};

export const NAV_ITEMS: Record<AppRole, readonly NavItem[]> = {
  admin: [
    { label: "Inicio", icon: "home", href: ROLE_HOME.admin },
    { label: "Deportistas", icon: "users", href: "/admin/deportistas" },
    { label: "Pagos", icon: "card" },
    { label: "Horarios", icon: "clock" },
    { label: "Más", icon: "target", show: "compact" },
    { label: "Entrenadores", icon: "user", show: "wide" },
    { label: "Paquetes", icon: "list", show: "wide" },
    { label: "Personalizados", icon: "calendar", show: "wide" },
    { label: "Documentos", icon: "list", show: "wide" },
    { label: "Asistencia", icon: "check", show: "wide" },
    { label: "Configuración", icon: "target", show: "wide" },
  ],
  coach: [
    { label: "Inicio", icon: "home", href: ROLE_HOME.coach },
    { label: "Asistencia", icon: "check" },
    { label: "Deportistas", icon: "users" },
    { label: "Agenda", icon: "calendar" },
  ],
  athlete: [
    { label: "Inicio", icon: "home", href: ROLE_HOME.athlete },
    { label: "Mis clases", icon: "calendar" },
    { label: "Pagos", icon: "card" },
    { label: "Mi plan", icon: "list" },
    { label: "Torneos", icon: "trophy", soon: true },
  ],
};

/** "Rol: …" line of the desktop account card. */
export const ROLE_LABEL: Record<AppRole, string> = {
  admin: "admin",
  coach: "entrenador",
  athlete: "deportista",
};

/** Label shown for items that are not available yet (ADR-0031). */
export const SOON_LABEL = "Próximamente";
