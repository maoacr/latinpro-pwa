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
  subpageTitle,
} from "./nav-config";
import { shellFocus, shellGlass, shellSoftText } from "./shell-styles";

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
 * Mobile bottom bar of the "Admin | Entrenador | Deportista · movil · *" artboards
 * (owner decisions L53, L55), hidden from md up: floating glass bar of 72 px, inset
 * 16 px, padding 0 × 8 px, items spaced around, 22 px icon over a 12 px label, the
 * current item as the blue-filled pill (primary 30 %, white). Admin: "Más" is current on
 * its list and on the sections outside the bar. Athlete: Torneos at 40 % with the 10 px
 * "Próximamente" line ("Pronto" in the artboards; business override ADR-0031).
 */
export function BottomNav({ role }: { role: AppRole }) {
  const pathname = usePathname();
  const items = BOTTOM_NAV_ITEMS[role];
  const moreCurrent = role === "admin" && isMoreCurrent(pathname);

  return (
    <nav
      aria-label="Navegación principal"
      className={cn(
        "fixed inset-x-4 bottom-4 z-40 h-18 rounded-[1.75rem] bg-secondary/28 px-2 md:hidden",
        shellGlass,
      )}
    >
      <ul className="flex h-full items-center justify-around">
        {items.map((item) => {
          const current =
            isCurrent(item, pathname) || (moreCurrent && item.label === MORE_LABEL);
          const body = (
            <>
              <Icon name={item.icon} className="size-5.5" />
              <span className="text-xs leading-[normal] font-semibold">{item.label}</span>
              {item.soon ? (
                <span className="text-[0.625rem] leading-[normal] font-medium text-muted-foreground">
                  {SOON_LABEL}
                </span>
              ) : null}
            </>
          );
          const base = cn(
            "flex flex-col items-center gap-1 rounded-[1rem] p-2 no-underline",
            current ? "bg-primary/30 text-primary-foreground" : shellSoftText,
          );
          return (
            <li key={item.label} className="flex">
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
                  aria-current={current ? "page" : undefined}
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
 * Page title (h1), from the navigation item of the current route (the side navigation
 * first, then the bottom bar, so the admin "Más" list is titled "Más"). 28 px / 1.1
 * under the mobile header of the "· movil · *" artboards; 36 px / 1.1 under the avatar
 * row on tablet and desktop, as in the "· inicio" artboards.
 */
export function ShellTitle({ role }: { role: AppRole }) {
  const pathname = usePathname();
  const item = [...NAV_ITEMS[role], ...BOTTOM_NAV_ITEMS[role]].find((entry) =>
    isCurrent(entry, pathname),
  );
  return (
    <h1 className="m-0 font-display text-[1.75rem] leading-[1.1] uppercase italic md:text-[2.25rem]">
      {subpageTitle(pathname) ?? item?.label ?? NAV_ITEMS[role][0].label}
    </h1>
  );
}
