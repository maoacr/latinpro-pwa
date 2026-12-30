"use client";

import { cn } from "cn";
import { AlertDialog } from "radix-ui";
import { useRef, useState } from "react";

import { shellDangerText, shellGlass } from "@/components/app-shell/shell-styles";
import { fieldError, primaryButton, secondaryButton } from "@/components/onboarding/styles";

/*
 * "Quitar foto" with its confirmation (brief §4.5 "remove (confirmation modal)"), on the
 * destructive dialog of the "grupo borrar" artboard.
 */

export const REMOVE_LABEL = "Quitar foto";
export const REMOVE_TITLE = "¿Quitar la foto?";
export const REMOVE_TEXT = "La foto se borra y en su lugar se ven las iniciales. No se puede deshacer.";

export function RemovePhoto({
  className,
  onRemove,
  focusAfter,
}: {
  className: string;
  /** Removes the photo; answers the message to show when it fails, or null. */
  onRemove: () => Promise<string | null>;
  /** Takes the focus once the photo, and this button with it, are gone. */
  focusAfter: React.RefObject<HTMLButtonElement | null>;
}) {
  const removed = useRef(false);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleOpenChange(next: boolean) {
    if (pending) return;
    setOpen(next);
    setError(null);
  }

  async function remove() {
    if (pending) return;
    setPending(true);
    setError(null);
    const problem = await onRemove();
    setPending(false);
    if (problem) return setError(problem);
    removed.current = true;
    setOpen(false);
  }

  return (
    <AlertDialog.Root open={open} onOpenChange={handleOpenChange}>
      <AlertDialog.Trigger className={cn(className, shellDangerText)}>{REMOVE_LABEL}</AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-background/60" />
        <AlertDialog.Content
          onCloseAutoFocus={(event) => {
            if (!removed.current) return;
            removed.current = false;
            event.preventDefault();
            focusAfter.current?.focus();
          }}
          className={cn(
            "fixed top-1/2 left-1/2 z-50 flex w-[calc(100%-2.5rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-[1.75rem] bg-card/90 p-7 text-foreground md:w-120",
            shellGlass,
          )}
        >
          <AlertDialog.Title className={cn("m-0 text-lg leading-[1.25] font-bold", shellDangerText)}>
            {REMOVE_TITLE}
          </AlertDialog.Title>
          <AlertDialog.Description className="m-0 text-sm leading-[1.5] font-medium text-foreground">
            {REMOVE_TEXT}
          </AlertDialog.Description>
          {error ? (
            <p role="alert" className={fieldError}>
              {error}
            </p>
          ) : null}
          <div className="mt-2 flex flex-col gap-4">
            <button
              type="button"
              onClick={remove}
              disabled={pending}
              aria-busy={pending || undefined}
              className={cn(primaryButton, "bg-destructive")}
            >
              {REMOVE_LABEL}
            </button>
            <AlertDialog.Cancel className={secondaryButton} disabled={pending}>
              Cancelar
            </AlertDialog.Cancel>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
