"use client";

import { cn } from "cn";
import Link from "next/link";
import { usePathname } from "next/navigation";

import type { AppRole } from "@/lib/auth/roles";

import { Icon } from "./icons";
import { NAV_ITEMS, type NavItem, SOON_LABEL } from "./nav-config";
import { shellFocus, shellGlass, shellNavText, shellSoonText } from "./shell-styles";

function isCurrent(item: NavItem, pathname: string) {
  return item.href !== undefined && pathname === item.href;
}

/**
 * Mobile bottom bar ("Estructura movil …"): floating glass bar, 72 px, icon over a
 * 11 px label, cyan when current. Hidden from md up.
 */
export function BottomNav({ role }: { role: AppRole }) {
  const pathname = usePathname();
  const items = NAV_ITEMS[role].filter((item) => item.show !== "wide");

  return (
    <nav
      aria-label="Navegación principal"
      className={cn(
        "fixed inset-x-3.5 bottom-3.5 z-40 h-18 rounded-[1.75rem] bg-secondary/28 p-2 md:hidden",
        shellGlass,
      )}
    >
      <ul className="flex h-full items-center">
        {items.map((item) => {
          const current = isCurrent(item, pathname);
          const body = (
            <>
              <Icon name={item.icon} className="size-5.5" />
              <span className="text-[0.6875rem] leading-[normal] font-semibold">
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
            current ? "text-accent" : "text-muted-foreground",
          );
          return (
            <li key={item.label} className="flex flex-1 justify-center">
              {item.href ? (
                <Link
                  href={item.href}
                  aria-current={current ? "page" : undefined}
                  className={cn(base, "px-1.5 py-0.5", shellFocus)}
                >
                  {body}
                </Link>
              ) : (
                <span
                  role="link"
                  aria-disabled="true"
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
 * Side navigation: icon rail on tablet ("Estructura tablet admin", 48 px squares) and
 * labeled list on desktop ("Estructura escritorio admin", 44 px rows). Current item:
 * cyan with a cyan-tinted fill and border.
 */
export function SideNav({ role }: { role: AppRole }) {
  const pathname = usePathname();

  return (
    <nav aria-label="Navegación principal">
      <ul className="flex flex-col gap-1.5">
        {NAV_ITEMS[role].map((item) => {
          const current = isCurrent(item, pathname);
          const label = item.soon ? `${item.label}, ${SOON_LABEL}` : item.label;
          const body = (
            <>
              <Icon name={item.icon} className="size-5.5 xl:size-5" />
              <span className="sr-only text-[0.9375rem] leading-[normal] font-semibold xl:not-sr-only">
                {item.label}
              </span>
              {item.soon ? (
                <span
                  className={cn(
                    "sr-only text-[0.625rem] leading-[normal] font-medium xl:not-sr-only",
                    "text-muted-foreground",
                  )}
                >
                  {SOON_LABEL}
                </span>
              ) : null}
            </>
          );
          const base = cn(
            "mx-auto flex size-12 items-center justify-center rounded-[0.875rem] border no-underline",
            "xl:mx-0 xl:h-11 xl:w-full xl:justify-start xl:gap-3 xl:px-3.5",
            current
              ? "border-accent/30 bg-accent/12 text-accent"
              : cn("border-transparent", shellNavText),
          );
          return (
            <li
              key={item.label}
              className={cn(
                item.show === "compact" && "xl:hidden",
                item.show === "wide" && "hidden xl:block",
              )}
            >
              {item.href ? (
                <Link
                  href={item.href}
                  aria-current={current ? "page" : undefined}
                  title={item.label}
                  className={cn(base, shellFocus)}
                >
                  {body}
                </Link>
              ) : (
                <span
                  role="link"
                  aria-disabled="true"
                  aria-label={label}
                  title={label}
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

/** Page title of the header (h1), from the navigation item of the current route. */
export function ShellTitle({ role }: { role: AppRole }) {
  const pathname = usePathname();
  const item = NAV_ITEMS[role].find((entry) => isCurrent(entry, pathname));
  return (
    <h1 className="m-0 font-display text-[1.75rem] leading-none uppercase italic md:text-[2rem]">
      {item?.label ?? NAV_ITEMS[role][0].label}
    </h1>
  );
}
