"use client";

import { cn } from "cn";
import { useRouter } from "next/navigation";
import { AlertDialog } from "radix-ui";
import { useEffect, useState } from "react";

import { primaryButton } from "@/components/admin/athletes/styles";
import { shellGlass } from "@/components/app-shell/shell-styles";

/*
 * "Entrenador · … · asistencia salir sin guardar": asks before leaving a class with marks
 * that were not saved, from "Volver", from any link of the app or when closing the tab.
 */

export const LEAVE_TITLE = "¿Salir sin guardar?";

export function leaveText(changes: number): string {
  return changes === 1
    ? "Tienes 1 cambio de asistencia sin guardar."
    : `Tienes ${changes} cambios de asistencia sin guardar.`;
}

/** The app link a plain click is about to follow, or null. */
function linkOf(event: MouseEvent): string | null {
  if (event.defaultPrevented || event.button !== 0) return null;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
  if (!(link instanceof HTMLAnchorElement) || link.target === "_blank") return null;
  return link.origin === window.location.origin ? link.href : null;
}

export function useLeaveGuard({ changes, onDiscard }: { changes: number; onDiscard: () => void }) {
  const router = useRouter();
  const [leave, setLeave] = useState<(() => void) | null>(null);
  const isDirty = changes > 0;

  useEffect(() => {
    if (!isDirty) return;
    const onClick = (event: MouseEvent) => {
      const href = linkOf(event);
      if (!href) return;
      event.preventDefault();
      event.stopPropagation();
      setLeave(() => () => router.push(href));
    };
    const onUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    // Before the click reaches the link.
    document.addEventListener("click", onClick, { capture: true });
    window.addEventListener("beforeunload", onUnload);
    return () => {
      document.removeEventListener("click", onClick, { capture: true });
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [isDirty, router]);

  return {
    /** Runs `go` now, or after confirming when there is something to lose. */
    request: (go: () => void) => (isDirty ? setLeave(() => go) : go()),
    dialog: (
      <AlertDialog.Root open={leave !== null} onOpenChange={(open) => !open && setLeave(null)}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-50 bg-background/60" />
          <AlertDialog.Content
            className={cn(
              "fixed top-1/2 left-1/2 z-50 flex w-[calc(100%-2.5rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-[1.75rem] bg-card/90 p-7 text-foreground md:w-120",
              shellGlass,
            )}
          >
            <AlertDialog.Title className="m-0 text-lg leading-[1.25] font-bold">{LEAVE_TITLE}</AlertDialog.Title>
            <AlertDialog.Description className="m-0 text-sm leading-[1.5] font-medium text-foreground">
              {leaveText(changes)}
            </AlertDialog.Description>
            <div className="mt-2 flex flex-col gap-4">
              <AlertDialog.Cancel className={primaryButton}>Seguir editando</AlertDialog.Cancel>
              <button
                type="button"
                className={cn(primaryButton, "bg-destructive")}
                onClick={() => {
                  const go = leave;
                  setLeave(null);
                  onDiscard();
                  go?.();
                }}
              >
                Salir sin guardar
              </button>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    ),
  };
}
