import type { AppRole } from "@/lib/auth/roles";
import { ROLE_HOME } from "@/lib/auth/roles";

import type { IconName } from "./icons";

/**
 * Navigation of each role, with the business rules of ADR-0031/ADR-0036: Torneos is
 * "Próximamente" and coaches have no Pagos.
 *
 * - `href`: only set when the destination exists. Items without it are shown as in the
 *   design but are not links yet (their screens come in later tasks).
 */
export type NavItem = {
  label: string;
  icon: IconName;
  href?: string;
  soon?: boolean;
};

/**
 * Side navigation (tablet compact and desktop expanded): one sidebar in two states
 * (ADR-0036, log L50), from the "Admin · tablet|escritorio · *", "Entrenador · …" and
 * "Deportista · …" artboards. Tablet shows every item with its icon over the label,
 * desktop the icon beside the label; the items and icons are the same in both states.
 */
export const NAV_ITEMS: Record<AppRole, readonly NavItem[]> = {
  admin: [
    { label: "Inicio", icon: "home", href: ROLE_HOME.admin },
    { label: "Deportistas", icon: "users", href: "/admin/deportistas" },
    { label: "Pagos", icon: "card" },
    { label: "Horarios", icon: "calendar" },
    { label: "Entrenadores", icon: "user" },
    { label: "Paquetes", icon: "tag" },
    { label: "Personalizados", icon: "list" },
    { label: "Documentos", icon: "file" },
    { label: "Asistencia", icon: "check" },
    { label: "Configuración", icon: "gear" },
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

/**
 * Mobile bottom bar. Admin: the four sections and "Más" of the "Admin · movil · *"
 * artboards (owner decision L53; Horarios with the calendar icon). Coach and athlete
 * ("Estructura movil entrenador | deportista"): the same items as their side rail.
 */
export const BOTTOM_NAV_ITEMS: Record<AppRole, readonly NavItem[]> = {
  admin: [
    { label: "Inicio", icon: "home", href: ROLE_HOME.admin },
    { label: "Deportistas", icon: "users", href: "/admin/deportistas" },
    { label: "Pagos", icon: "card" },
    { label: "Horarios", icon: "calendar" },
    { label: "Más", icon: "target" },
  ],
  coach: NAV_ITEMS.coach,
  athlete: NAV_ITEMS.athlete,
};

/** Label of the admin bottom bar item that stands for the sections outside the bar. */
export const MORE_LABEL = "Más";

/** Label shown for items that are not available yet (ADR-0031). */
export const SOON_LABEL = "Próximamente";
