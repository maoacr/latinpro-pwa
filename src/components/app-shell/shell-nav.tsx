"use client";

import { cn } from "cn";
import Link from "next/link";
import { usePathname } from "next/navigation";

import type { AppRole } from "@/lib/auth/roles";

import { Icon } from "./icons";
import {
  BOTTOM_NAV_ITEMS,
  MORE_LABEL,
  NAV_ITEMS,
  type NavItem,
  SOON_LABEL,
} from "./nav-config";
import { shellFocus, shellGlass, shellSoftText, shellSoonText } from "./shell-styles";

const ROLE_HOMES = new Set(["/admin", "/entrenador", "/deportista"]);

/** Exact match; non-home sections also stay current on their nested pages (e.g. /nueva). */
function isCurrent(item: NavItem, pathname: string) {
  if (item.href === undefined) return false;
  if (pathname === item.href) return true;
  return !ROLE_HOMES.has(item.href) && pathname.startsWith(`${item.href}/`);
}

/** Admin: "Más" is current on a section that is not in the bottom bar. */
function isMoreCurrent(pathname: string) {
  const inBar = new Set(BOTTOM_NAV_ITEMS.admin.map((item) => item.label));
  return NAV_ITEMS.admin.some((item) => !inBar.has(item.label) && isCurrent(item, pathname));
}

/**
 * Mobile bottom bar, floating glass bar of 72 px hidden from md up.
 *
 * - admin ("Admin · movil · *", owner decision L53): inset 16 px, padding 0 × 8 px,
 *   items spaced around, 22 px icon over a 12 px label, the current item as the
 *   blue-filled pill (primary 30 %, white); "Más" is current on the sections outside
 *   the bar.
 * - coach and athlete ("Estructura movil …"): inset 14 px, icon over a 11 px label,
 *   cyan when current.
 */
export function BottomNav({ role }: { role: AppRole }) {
  const pathname = usePathname();
  const items = BOTTOM_NAV_ITEMS[role];
  const board = role === "admin";
  const moreCurrent = board && isMoreCurrent(pathname);

  return (
    <nav
      aria-label="Navegación principal"
      className={cn(
        "fixed z-40 h-18 rounded-[1.75rem] bg-secondary/28 md:hidden",
        board ? "inset-x-4 bottom-4 px-2" : "inset-x-3.5 bottom-3.5 p-2",
        shellGlass,
      )}
    >
      <ul className={cn("flex h-full items-center", board && "justify-around")}>
        {items.map((item) => {
          const current =
            isCurrent(item, pathname) || (moreCurrent && item.label === MORE_LABEL);
          const body = (
            <>
              <Icon name={item.icon} className="size-5.5" />
              <span
                className={cn(
                  "leading-[normal] font-semibold",
                  board ? "text-xs" : "text-[0.6875rem]",
                )}
              >
                {item.label}
              </span>
              {item.soon ? (
                <span
                  className={cn("text-[0.5625rem] leading-[normal] font-semibold", shellSoonText)}
                >
                  {SOON_LABEL}
                </span>
              ) : null}
            </>
          );
          const base = cn(
            "flex flex-col items-center gap-1 rounded-[1rem] no-underline",
            board
              ? cn("p-2", current ? "bg-primary/30 text-primary-foreground" : shellSoftText)
              : current
                ? "text-accent"
                : "text-muted-foreground",
          );
          return (
            <li key={item.label} className={cn("flex", !board && "flex-1 justify-center")}>
              {item.href ? (
                <Link
                  href={item.href}
                  aria-current={current ? "page" : undefined}
                  className={cn(base, !board && "px-1.5 py-0.5", shellFocus)}
                >
                  {body}
                </Link>
              ) : (
                <span
                  role="link"
                  aria-disabled="true"
                  aria-current={current ? "page" : undefined}
                  className={cn(base, item.soon && "opacity-55")}
                >
                  {body}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * Side rail navigation of the "Admin | Entrenador | Deportista · tablet|escritorio · *"
 * artboards: one sidebar in two states (ADR-0036). Tablet (compact): every item, the
 * icon over a 12 px label; desktop (expanded): the icon beside a 15 px label. The
 * current item is a blue-filled pill (primary 30 %, white text). Torneos keeps the
 * business override: disabled, "Próximamente".
 */
export function RailNav({ role }: { role: AppRole }) {
  const pathname = usePathname();

  return (
    <nav aria-label="Navegación principal">
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {NAV_ITEMS[role].map((item) => {
          const current = isCurrent(item, pathname);
          const body = (
            <>
              <Icon name={item.icon} className="size-5.5 shrink-0" />
              <span className="text-xs leading-[normal] font-semibold xl:text-[0.9375rem]">
                {item.label}
              </span>
              {item.soon ? (
                <span className="text-[0.625rem] leading-[normal] font-medium text-muted-foreground">
                  {SOON_LABEL}
                </span>
              ) : null}
            </>
          );
          const base = cn(
            "flex flex-col items-center gap-1 rounded-[1rem] p-2 text-center no-underline",
            "xl:flex-row xl:gap-4 xl:px-4 xl:text-left",
            current ? "bg-primary/30 text-primary-foreground" : shellSoftText,
          );
          return (
            <li key={item.label}>
              {item.href ? (
                <Link
                  href={item.href}
                  aria-current={current ? "page" : undefined}
                  className={cn(base, shellFocus)}
                >
                  {body}
                </Link>
              ) : (
                <span
                  role="link"
                  aria-disabled="true"
                  aria-label={item.soon ? `${item.label}, ${SOON_LABEL}` : undefined}
                  className={cn(base, item.soon && "opacity-40")}
                >
                  {body}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * Page title (h1), from the navigation item of the current route. On tablet and
 * desktop it sits under the avatar row at 36 px / 1.1, as in the "· inicio" artboards.
 * On mobile, "rail" (coach, athlete) is the 28 px header title of "Estructura movil …";
 * "board" (admin) is the 28 px / 1.1 title under the header of "Admin · movil · *".
 */
export function ShellTitle({ role, variant }: { role: AppRole; variant: "rail" | "board" }) {
  const pathname = usePathname();
  const item = NAV_ITEMS[role].find((entry) => isCurrent(entry, pathname));
  return (
    <h1
      className={cn(
        "m-0 font-display text-[1.75rem] uppercase italic md:text-[2.25rem] md:leading-[1.1]",
        variant === "rail" ? "leading-none" : "leading-[1.1]",
      )}
    >
      {item?.label ?? NAV_ITEMS[role][0].label}
    </h1>
  );
}
