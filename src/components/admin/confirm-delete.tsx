"use client";

import { cn } from "cn";
import { AlertDialog } from "radix-ui";
import { useState } from "react";

import { fieldError, primaryButton, secondaryButton } from "@/components/admin/athletes/styles";
import { shellDangerText, shellGlass } from "@/components/app-shell/shell-styles";

/*
 * The designed destructive confirmation ("Admin · movil|tablet|escritorio · grupo borrar"):
 * the button that opens it, what is lost, and the button that does it.
 */
export function ConfirmDelete({
  trigger,
  title,
  text,
  confirm,
  run,
}: {
  /** The button that opens the dialog. */
  trigger: React.ReactElement;
  title: string;
  text: string;
  /** Text of the button that deletes. */
  confirm: string;
  /** Deletes; answers the error to show, or null when it is done. */
  run: () => Promise<string | null>;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleOpenChange(next: boolean) {
    if (pending) return;
    setOpen(next);
    setError(null);
  }

  async function handleConfirm() {
    if (pending) return;
    setPending(true);
    setError(null);
    const problem = await run();
    setPending(false);
    setError(problem);
    if (problem === null) setOpen(false);
  }

  return (
    <AlertDialog.Root open={open} onOpenChange={handleOpenChange}>
      <AlertDialog.Trigger asChild>{trigger}</AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-background/60" />
        <AlertDialog.Content
          className={cn(
            "fixed top-1/2 left-1/2 z-50 flex w-[calc(100%-2.5rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-[1.75rem] bg-card/90 p-7 text-foreground md:w-120",
            shellGlass,
          )}
        >
          <AlertDialog.Title className={cn("m-0 text-lg leading-[1.25] font-bold", shellDangerText)}>
            {title}
          </AlertDialog.Title>
          <AlertDialog.Description className="m-0 text-sm leading-[1.5] font-medium text-foreground">
            {text}
          </AlertDialog.Description>
          {error ? (
            <p role="alert" className={fieldError}>
              {error}
            </p>
          ) : null}
          <div className="mt-2 flex flex-col gap-4">
            <button
              type="button"
              onClick={handleConfirm}
              disabled={pending}
              aria-busy={pending || undefined}
              className={cn(primaryButton, "bg-destructive text-primary-foreground")}
            >
              {confirm}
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
