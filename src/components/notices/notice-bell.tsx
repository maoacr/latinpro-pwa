"use client";

import { cn } from "cn";
import Link from "@/components/navigation/app-link";
import { usePathname } from "next/navigation";

import { Icon } from "@/components/app-shell/icons";
import { shellFocus, shellTriggerAvatar } from "@/components/app-shell/shell-styles";

/** Where the focus goes when a message of the shell is put away. */
export const BELL_ID = "campana";

/**
 * Way into "Notificaciones" from every screen, beside the avatar and with its look. The
 * artboards draw the screen and not how she gets to it.
 */
export function NoticeBell({ href, unread }: { href: string; unread: number }) {
  const current = usePathname() === href;
  return (
    <Link
      id={BELL_ID}
      href={href}
      aria-current={current ? "page" : undefined}
      aria-label={unread > 0 ? `Notificaciones, ${unread} sin leer` : "Notificaciones"}
      className={cn(shellTriggerAvatar.board, "relative no-underline", current && "bg-primary/30", shellFocus)}
    >
      <Icon name="bell" className="size-4.5" />
      {unread > 0 ? (
        <span
          aria-hidden="true"
          className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[0.6875rem] leading-none font-bold text-primary-foreground ring-2 ring-background"
        >
          {unread > 9 ? "9+" : unread}
        </span>
      ) : null}
    </Link>
  );
}
