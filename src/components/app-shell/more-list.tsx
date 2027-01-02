"use client";

import { cn } from "cn";
import Link from "@/components/navigation/app-link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ROLE_HOME } from "@/lib/auth/roles";

import { Icon } from "./icons";
import { MORE_ITEMS, MORE_LABEL } from "./nav-config";
import { shellCard, shellDangerText, shellListIcon, shellSoonText } from "./shell-styles";
import { LogoutConfirm } from "./user-menu";

/** Tailwind `md` breakpoint: from here the side rail shows every section. */
const TABLET_UP = "(min-width: 48rem)";

const rowClass = cn(
  "flex h-15 w-full items-center gap-3.5 px-4 text-left text-base leading-[normal] font-semibold no-underline",
  "outline-none focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-solid focus-visible:outline-ring",
);

/**
 * Admin "Más" list of the "Estructura movil mas" artboard (owner decision L55): one
 * glass card (radius 24 px) of 60 px rows, each a 22 px icon, the 16 px label and a
 * chevron, divided by white 8 % lines, closed by "Cerrar sesión" in the danger color,
 * which opens the designed confirmation. Destinations without a screen yet are shown as
 * designed but inactive. Mobile only: from tablet up the rail lists every section, so
 * the route goes to the admin home.
 */
export function MoreList({ logoutAction }: { logoutAction: () => Promise<void> }) {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia(TABLET_UP);
    const leave = () => {
      if (query.matches) router.replace(ROLE_HOME.admin);
    };
    leave();
    query.addEventListener("change", leave);
    return () => query.removeEventListener("change", leave);
  }, [router]);

  return (
    <div className={cn("overflow-hidden rounded-[1.5rem] md:hidden", shellCard)}>
      <ul aria-label={MORE_LABEL} className="m-0 list-none p-0">
        {MORE_ITEMS.map((item) => {
          const body = (
            <>
              <Icon name={item.icon} className={cn("size-5.5 shrink-0", shellListIcon)} />
              <span className="flex-1">{item.label}</span>
              <Icon name="chevron" className={cn("size-4.5 shrink-0", shellSoonText)} />
            </>
          );
          const className = cn(rowClass, "border-b border-primary-foreground/8 text-foreground");
          return (
            <li key={item.label}>
              {item.href ? (
                <Link href={item.href} className={className}>
                  {body}
                </Link>
              ) : (
                <span role="link" aria-disabled="true" className={className}>
                  {body}
                </span>
              )}
            </li>
          );
        })}
        <li>
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            className={cn(rowClass, "cursor-pointer border-0 bg-transparent", shellDangerText)}
          >
            <Icon name="logout" className="size-5.5 shrink-0" />
            Cerrar sesión
          </button>
        </li>
      </ul>
      <LogoutConfirm
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        logoutAction={logoutAction}
      />
    </div>
  );
}
