import type { AppRole } from "@/lib/auth/roles";
import { ADMIN_ATTENDANCE_PATH, COACH_ATTENDANCE_PATH } from "@/lib/attendance/classes";
import { COACH_ATHLETES_PATH } from "@/lib/coach-athletes/paths";
import { ADMIN_DOCUMENTS_PATH, OWN_DOCUMENTS_PATH } from "@/lib/documents/paths";
import { ACADEMY_HOURS_PATH, COACH_HOURS_PATH } from "@/lib/hours/paths";
import { NOTICES_PATH, REMINDERS_PATH } from "@/lib/notices/paths";
import { ADMIN_PERSONALIZED, ATHLETE_PERSONALIZED, COACH_PERSONALIZED } from "@/lib/personalized/paths";
import { GROUP_CLASSES_PATH } from "@/lib/schedule/paths";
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
    { label: "Pagos", icon: "card", href: "/admin/pagos" },
    { label: "Horarios", icon: "calendar", href: "/admin/horarios" },
    { label: "Entrenadores", icon: "user", href: "/admin/entrenadores" },
    { label: "Paquetes", icon: "tag", href: "/admin/paquetes" },
    { label: "Personalizados", icon: "list", href: ADMIN_PERSONALIZED.list },
    { label: "Documentos", icon: "file", href: ADMIN_DOCUMENTS_PATH },
    { label: "Asistencia", icon: "check", href: ADMIN_ATTENDANCE_PATH },
    { label: "Configuración", icon: "gear", href: "/admin/configuracion" },
  ],
  coach: [
    { label: "Inicio", icon: "home", href: ROLE_HOME.coach },
    { label: "Asistencia", icon: "check", href: COACH_ATTENDANCE_PATH },
    { label: "Deportistas", icon: "users", href: COACH_ATHLETES_PATH },
    { label: "Agenda", icon: "calendar", href: "/entrenador/agenda" },
  ],
  athlete: [
    { label: "Inicio", icon: "home", href: ROLE_HOME.athlete },
    { label: "Mis clases", icon: "calendar", href: "/deportista/clases" },
    { label: "Pagos", icon: "card", href: "/deportista/pagos" },
    { label: "Mi plan", icon: "list", href: "/deportista/plan" },
    { label: "Torneos", icon: "trophy", soon: true },
  ],
};

/** Label of the admin bottom bar item that stands for the sections outside the bar. */
export const MORE_LABEL = "Más";

/** Admin "Más" list (mobile only; owner decision L55). */
export const MORE_HREF = "/admin/mas";

/**
 * Mobile bottom bar. Admin: the four sections and "Más" of the "Admin · movil · *"
 * artboards (owner decision L53; Horarios with the calendar icon). Coach and athlete
 * ("Entrenador | Deportista · movil · *", owner decision L55): the same items as their
 * side rail.
 */
export const BOTTOM_NAV_ITEMS: Record<AppRole, readonly NavItem[]> = {
  admin: [
    { label: "Inicio", icon: "home", href: ROLE_HOME.admin },
    { label: "Deportistas", icon: "users", href: "/admin/deportistas" },
    { label: "Pagos", icon: "card", href: "/admin/pagos" },
    { label: "Horarios", icon: "calendar", href: "/admin/horarios" },
    { label: MORE_LABEL, icon: "target", href: MORE_HREF },
  ],
  coach: NAV_ITEMS.coach,
  athlete: NAV_ITEMS.athlete,
};

/** "Mi cuenta" of the user menu (ADR-0035): the athlete's exists; the others come later. */
export const ACCOUNT_HREF: Partial<Record<AppRole, string>> = { athlete: "/deportista/mi-cuenta" };

/** "Mis documentos" of the user menu: what the academy asks of an athlete or a coach (ADR-0033). */
export const DOCUMENTS_HREF: Partial<Record<AppRole, string>> = OWN_DOCUMENTS_PATH;

/** Destination of an admin section, from the side navigation (one source of truth). */
const adminHref = (label: string) => NAV_ITEMS.admin.find((item) => item.label === label)?.href;

/**
 * Rows of the admin "Más" list, with the icons of the "Estructura movil mas" artboard
 * (owner decision L55). "Cerrar sesión" closes the list and is not a destination.
 * "Mi cuenta" (ADR-0035) is built in a later task.
 */
export const MORE_ITEMS: readonly NavItem[] = (
  [
    ["Entrenadores", "user"],
    ["Paquetes", "list"],
    ["Personalizados", "calendar"],
    ["Documentos", "list"],
    ["Asistencia", "check"],
    ["Configuración", "target"],
  ] as const
)
  .map(([label, icon]): NavItem => {
    const href = adminHref(label);
    return href ? { label, icon, href } : { label, icon };
  })
  .concat({ label: "Mi cuenta", icon: "user" });

/** Label shown for items that are not available yet (ADR-0031). */
export const SOON_LABEL = "Próximamente";

const MONTH_NAME = new Intl.DateTimeFormat("es-CO", { month: "long", timeZone: "UTC" });

const ADMIN_PAYMENT = /^\/admin\/pagos\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Screens of the personalized classes: the list, "agendar", one class and "mover". */
const PERSONALIZED = new RegExp(
  `^(?:${ADMIN_PERSONALIZED.list}|${ATHLETE_PERSONALIZED.list}|${COACH_PERSONALIZED})(/[^/]+)?(/mover)?$`,
);

function personalizedTitle(pathname: string): string | null {
  const match = PERSONALIZED.exec(pathname);
  if (!match) return null;
  if (match[2]) return "Mover clase";
  if (match[1] === "/agendar") return "Agendar clase";
  return match[1] ? "Clase personalizada" : "Clases personalizadas";
}

const COACH_ATHLETE = new RegExp(`^${COACH_ATHLETES_PATH}/[^/]+$`);

const COACH_HOURS = /^\/admin\/entrenadores\/[^/]+\/horario$/;

const NOTICES = new Set<string>(Object.values(NOTICES_PATH));

const OWN_DOCUMENTS = new RegExp(`^(?:${Object.values(OWN_DOCUMENTS_PATH).join("|")})(/subir/[^/]+)?$`);

const PAYMENT_MONTH = /^\/deportista\/pagos\/(\d{4})-(0[1-9]|1[0-2])(\/bre-b|\/comprobante)?$/;

/**
 * Title of a screen below a navigation item, when its artboard has its own (S3): the athlete's
 * "Historial", "Pago de {mes}", "Pagar con Bre-B" and "Subir comprobante", the "Mis documentos" of
 * the athlete and the coach with "Subir documento", the admin's "Grupos y horarios" behind the
 * "Horarios" item, the hours of the academy and of a coach, the "Perfil" of an athlete of the
 * coach, a class of a group, the personalized classes, "Notificaciones", "Recordatorios" and the
 * coach's "Hoy" behind "Inicio". Null keeps the navigation item's label.
 */
export function subpageTitle(pathname: string): string | null {
  if (NOTICES.has(pathname)) return "Notificaciones";
  if (pathname === REMINDERS_PATH) return "Recordatorios";
  if (ADMIN_PAYMENT.test(pathname)) return "Revisar comprobante";
  if (pathname === "/admin/horarios") return "Grupos y horarios";
  if (pathname === ACADEMY_HOURS_PATH) return "Horario de la academia";
  if (COACH_ATHLETE.test(pathname)) return "Perfil";
  if (COACH_HOURS.test(pathname)) return "Horario del entrenador";
  if (pathname === COACH_HOURS_PATH) return "Mis horas";
  if (pathname.startsWith(`${GROUP_CLASSES_PATH}/`)) return "Clase de grupo";
  if (pathname === ROLE_HOME.coach) return "Hoy";
  if (pathname === "/deportista/pagos/historial") return "Historial";
  if (pathname === ACCOUNT_HREF.athlete) return "Mi cuenta";
  const document = OWN_DOCUMENTS.exec(pathname);
  if (document) return document[1] ? "Subir documento" : "Mis documentos";
  const match = PAYMENT_MONTH.exec(pathname);
  if (!match) return personalizedTitle(pathname);
  if (match[3] === "/bre-b") return "Pagar con Bre-B";
  if (match[3] === "/comprobante") return "Subir comprobante";
  return `Pago de ${MONTH_NAME.format(new Date(`${match[1]}-${match[2]}-01T00:00:00Z`))}`;
}
