"use client";

import { cn } from "cn";
import Link from "@/components/navigation/app-link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

import type { AppRole } from "@/lib/auth/roles";

import { Icon } from "./icons";
import {
  BOTTOM_NAV_ITEMS,
  MORE_ITEMS,
  MORE_LABEL,
  NAV_ITEMS,
  type NavItem,
  subpageTitle,
} from "./nav-config";
import { shellFocus, shellGlass, shellSoftText } from "./shell-styles";

const ROLE_HOMES = new Set(["/admin", "/entrenador", "/deportista"]);

/** A tap answers on the item itself, before its screen arrives. */
const pendingPill = "has-data-pending:bg-primary/30 has-data-pending:text-primary-foreground";

/**
 * Draws with the address of the page. In a screen with a part of its address that is only known when
 * somebody opens it ("/admin/deportistas/[id]") that arrives a moment after the rest: until then
 * `View` draws with no address, so those screens also have a skeleton ready before the tap (L106).
 */
function WithPathname({ role, View }: { role: AppRole; View: (props: ViewProps) => React.ReactNode }) {
  return (
    <Suspense fallback={<View role={role} pathname={null} />}>
      <AtPathname role={role} View={View} />
    </Suspense>
  );
}

type ViewProps = { role: AppRole; pathname: string | null };

function AtPathname({ role, View }: { role: AppRole; View: (props: ViewProps) => React.ReactNode }) {
  return <View role={role} pathname={usePathname()} />;
}

/** Exact match; non-home sections also stay current on their nested pages (e.g. /nueva). */
function isCurrent(item: NavItem, pathname: string | null) {
  if (item.href === undefined || pathname === null) return false;
  if (pathname === item.href) return true;
  return !ROLE_HOMES.has(item.href) && pathname.startsWith(`${item.href}/`);
}

/** Admin: "Más" is current on every destination of its list. */
const isMoreCurrent = (pathname: string | null) => MORE_ITEMS.some((item) => isCurrent(item, pathname));

/**
 * Mobile bottom bar of the "Admin | Entrenador | Deportista · movil · *" artboards
 * (owner decisions L53, L55), hidden from md up: floating glass bar of 72 px, inset
 * 16 px, padding 0 × 8 px, items spaced around, 22 px icon over a 12 px label, the
 * current item as the blue-filled pill (primary 30 %, white). Admin: "Más" is current on
 * its list and on the sections outside the bar. Five long labels do not fit a narrow phone
 * with the 8 px sides and the 12 px text of the artboards, so both shrink there.
 */
export const BottomNav = ({ role }: { role: AppRole }) => <WithPathname role={role} View={BottomNavView} />;

function BottomNavView({ role, pathname }: ViewProps) {
  const items = BOTTOM_NAV_ITEMS[role];
  const moreCurrent = role === "admin" && isMoreCurrent(pathname);

  return (
    <nav
      aria-label="Navegación principal"
      className={cn(
        "fixed inset-x-4 bottom-4 z-40 h-18 rounded-[1.75rem] bg-secondary/28 px-2 max-[359px]:px-1 md:hidden",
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
              <span className="text-xs leading-[normal] font-semibold whitespace-nowrap max-[389px]:text-[0.6875rem] max-[343px]:text-[0.625rem]">
                {item.label}
              </span>
            </>
          );
          const base = cn(
            "flex flex-col items-center gap-1 rounded-[1rem] p-2 no-underline max-[413px]:px-1 max-[359px]:px-0",
            current ? "bg-primary/30 text-primary-foreground" : cn(shellSoftText, pendingPill),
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
                  className={base}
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
 * current item is a blue-filled pill (primary 30 %, white text).
 */
export const RailNav = ({ role }: { role: AppRole }) => <WithPathname role={role} View={RailNavView} />;

function RailNavView({ role, pathname }: ViewProps) {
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
            </>
          );
          const base = cn(
            "flex flex-col items-center gap-1 rounded-[1rem] p-2 text-center no-underline",
            "xl:flex-row xl:gap-4 xl:px-4 xl:text-left",
            current ? "bg-primary/30 text-primary-foreground" : cn(shellSoftText, pendingPill),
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
                  className={base}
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

/** Name of a screen of this role: its own title, or the one of its navigation item. */
export function screenTitle(role: AppRole, pathname: string): string {
  const item = [...NAV_ITEMS[role], ...BOTTOM_NAV_ITEMS[role]].find((entry) => isCurrent(entry, pathname));
  return subpageTitle(pathname) ?? item?.label ?? NAV_ITEMS[role][0].label;
}

/**
 * Page title (h1), from the navigation item of the current route (the side navigation
 * first, then the bottom bar, so the admin "Más" list is titled "Más"). 28 px / 1.1
 * under the mobile header of the "· movil · *" artboards; 36 px / 1.1 under the avatar
 * row on tablet and desktop, as in the "· inicio" artboards.
 */
export const ShellTitle = ({ role }: { role: AppRole }) => <WithPathname role={role} View={TitleView} />;

function TitleView({ role, pathname }: ViewProps) {
  return (
    <h1 className="m-0 font-display text-[1.75rem] leading-[1.1] uppercase italic md:text-[2.25rem]">
      {/* A space keeps the height of the line while the title arrives. */}
      {pathname === null ? "\u00a0" : screenTitle(role, pathname)}
    </h1>
  );
}
