"use client";

import { cn } from "cn";
import Link from "@/components/navigation/app-link";
import { usePathname } from "next/navigation";
import { startTransition, useEffect, useRef, useSyncExternalStore } from "react";

import type { NoticeActionResult } from "@/app/notificaciones/actions";
import { rowMeta, rowName } from "@/components/admin/athletes/styles";
import { Icon } from "@/components/app-shell/icons";
import { shellFocus } from "@/components/app-shell/shell-styles";
import { textButton } from "@/components/attendance/styles";
import type { NoticeItem } from "@/lib/notices/data";
import { isOnline, subscribeToConnection } from "@/lib/offline/connection";
import { subscribeToTold, tell, toldUntil } from "@/lib/notices/told";

import { BELL_ID } from "./notice-bell";
import { useLiveScreen } from "./use-live-screen";

/*
 * The last notice she has not been told of, over the content of any screen (ADR-0039, log L108).
 * It stays until she opens it or puts it away, and never takes the focus: a region apart says it
 * to a screen reader. Solid, because it stays on top while the content goes under it. In the
 * center it shows nothing, because the list has it.
 */

const action = cn(textButton, "inline-flex min-h-11 items-center");

export function NoticeMessage({
  userId,
  mark,
  news,
  centerHref,
  markReadAction,
}: {
  userId: string;
  /** What the bell says (`bellMark`). */
  mark: string;
  /** Unread and recent, last first. */
  news: readonly NoticeItem[];
  centerHref: string;
  markReadAction: (ids: string[]) => Promise<NoticeActionResult>;
}) {
  useLiveScreen(userId, mark);
  const isCenter = usePathname() === centerHref;
  const online = useSyncExternalStore(subscribeToConnection, isOnline, () => true);
  // The server does not know: nothing until the page is hers.
  const told = useSyncExternalStore(subscribeToTold, () => toldUntil(userId), () => null);

  const fresh = told === null ? [] : news.filter(({ createdAt }) => createdAt > told);
  const last = fresh.at(0);

  // What she saw in the center needs no message when she leaves it.
  const lastAt = useRef<string | null>(null);
  useEffect(() => {
    lastAt.current = news.at(0)?.createdAt ?? null;
  }, [news]);
  useEffect(() => {
    if (!isCenter) return;
    return () => {
      if (lastAt.current) tell(userId, lastAt.current);
    };
  }, [isCenter, userId]);

  /** She has read it whole here. The others stay in the bell. */
  function putAway(notice: NoticeItem) {
    tell(userId, notice.createdAt);
    // If it is not saved it stays unread in the center: nothing is lost.
    startTransition(async () => void (await markReadAction([notice.id]).catch(() => null)));
  }

  return (
    <>
      <p role="status" className="sr-only">
        {last ? `${last.title}. ${last.detail}` : ""}
      </p>
      {last && !isCenter ? (
        <section
          aria-label="Aviso nuevo"
          data-notice-message=""
          className={cn(
            "flex items-start gap-3 rounded-[1.25rem] border border-accent/30 py-2 pr-2 pl-4 shadow-lg md:w-full md:max-w-md md:self-end",
            "bg-[color-mix(in_srgb,var(--primary)_22%,var(--background))]",
            // Without signal the banner takes that place.
            online && "sticky top-2 z-30",
          )}
        >
          <Icon name="bell" className="mt-2.5 size-5 shrink-0" />
          <div className="min-w-0 flex-1 pt-2">
            <p className={cn(rowName, "m-0")}>{last.title}</p>
            <p className={cn(rowMeta, "m-0")}>{last.detail}</p>
            <div className="flex flex-wrap gap-x-6">
              <Link href={last.href} onClick={() => putAway(last)} className={action}>
                Ver detalle
              </Link>
              {fresh.length > 1 ? (
                <Link href={centerHref} className={action}>
                  Ver todas
                </Link>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            aria-label={`Cerrar el aviso: ${last.title}`}
            onClick={() => {
              putAway(last);
              document.getElementById(BELL_ID)?.focus({ preventScroll: true });
            }}
            className={cn(
              "flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-inherit",
              shellFocus,
            )}
          >
            <Icon name="close" className="size-4.5" />
          </button>
        </section>
      ) : null}
    </>
  );
}
