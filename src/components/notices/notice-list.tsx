"use client";

import { cn } from "cn";
import Link from "@/components/navigation/app-link";
import { startTransition, useOptimistic } from "react";
import { toast } from "sonner";

import type { NoticeActionResult } from "@/app/notificaciones/actions";
import { listDivider, rowMeta, rowName, secondaryButton, sectionCard } from "@/components/admin/athletes/styles";
import { Icon } from "@/components/app-shell/icons";
import { shellFocus } from "@/components/app-shell/shell-styles";
import { badgeTones, emptyCard, emptyTitle } from "@/components/payments/styles";
import type { NoticeItem } from "@/lib/notices/data";

/*
 * "Admin | Entrenador | Deportista · movil|tablet|escritorio · notificaciones": the last ones
 * first, the unread with the "Nueva" chip. Each one opens the screen that has the rest.
 */

export type NoticeRow = NoticeItem & { ago: string };

export const MARK_ALL = "Marcar todas como leídas";
const MARK_ERROR = "No pudimos guardarlo. Inténtalo de nuevo.";

export function NoticeList({
  notices,
  markReadAction,
}: {
  notices: readonly NoticeRow[];
  /** Some of them, or null for all. */
  markReadAction: (ids: string[] | null) => Promise<NoticeActionResult>;
}) {
  const [rows, showAsRead] = useOptimistic(notices, (current, ids: string[] | null) =>
    current.map((row) => (ids === null || ids.includes(row.id) ? { ...row, unread: false } : row)),
  );

  function markRead(ids: string[] | null) {
    startTransition(async () => {
      showAsRead(ids);
      const result = await markReadAction(ids).catch(() => null);
      // One she opens is already on another screen: only the button she pressed answers.
      if (result?.status !== "saved" && ids === null) toast.error(MARK_ERROR);
    });
  }

  if (rows.length === 0) {
    return (
      <section className={emptyCard} aria-labelledby="sin-notificaciones">
        <Icon name="bell" className="size-8 text-muted-foreground" />
        <h2 id="sin-notificaciones" className={emptyTitle}>
          No tienes notificaciones
        </h2>
        <p className={cn(rowMeta, "max-w-72")}>Aquí verás los avisos de la academia.</p>
      </section>
    );
  }

  return (
    <>
      {rows.some(({ unread }) => unread) ? (
        <button type="button" onClick={() => markRead(null)} className={cn(secondaryButton, "w-full md:w-fit")}>
          {MARK_ALL}
        </button>
      ) : null}
      <section className={cn(sectionCard, "py-2 md:py-4")} aria-label="Notificaciones">
        <ul className="m-0 list-none p-0">
          {rows.map((row) => (
            <li key={row.id} className={listDivider}>
              <Link
                href={row.href}
                onClick={() => row.unread && markRead([row.id])}
                className={cn(
                  "flex items-center justify-between gap-4 rounded-lg py-4 text-foreground no-underline",
                  shellFocus,
                )}
              >
                <span className="flex min-w-0 flex-col gap-1">
                  <span className={rowName}>{row.title}</span>
                  <span className={rowMeta}>{row.detail}</span>
                  <span className={rowMeta}>
                    <time dateTime={row.createdAt}>{row.ago}</time>
                  </span>
                </span>
                {row.unread ? <span className={badgeTones.award}>Nueva</span> : null}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
