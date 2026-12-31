"use client";

import { cn } from "cn";
import { AlertDialog } from "radix-ui";

import { fieldError, primaryButton, secondaryButton } from "@/components/admin/athletes/styles";
import { shellDangerText, shellGlass } from "@/components/app-shell/shell-styles";

/*
 * The dialog of "grupo borrar" and "documento reemplazar" ("Admin | Deportista · movil|tablet|
 * escritorio"): a question, what happens, the button that does it and "Cancelar".
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  trigger,
  title,
  text,
  confirm,
  danger = false,
  ready = true,
  pending = false,
  error = null,
  onConfirm,
  onCloseAutoFocus,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The button that opens it, when it is one. */
  trigger?: React.ReactElement;
  title: string;
  text: string;
  /** Text of the button that goes ahead. */
  confirm: string;
  /** Something is lost. */
  danger?: boolean;
  /** False while something in the dialog is missing. */
  ready?: boolean;
  pending?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCloseAutoFocus?: (event: Event) => void;
  children?: React.ReactNode;
}) {
  return (
    <AlertDialog.Root open={open} onOpenChange={(next) => (pending ? undefined : onOpenChange(next))}>
      {trigger ? <AlertDialog.Trigger asChild>{trigger}</AlertDialog.Trigger> : null}
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-background/60" />
        <AlertDialog.Content
          onCloseAutoFocus={onCloseAutoFocus}
          className={cn(
            "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2.5rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-[1.75rem] bg-card/90 p-7 text-foreground md:w-120",
            shellGlass,
          )}
        >
          <AlertDialog.Title className={cn("m-0 text-lg leading-[1.25] font-bold break-words", danger && shellDangerText)}>
            {title}
          </AlertDialog.Title>
          <AlertDialog.Description className="m-0 text-sm leading-[1.5] font-medium break-words text-foreground">
            {text}
          </AlertDialog.Description>
          {children}
          {error ? (
            <p role="alert" className={fieldError}>
              {error}
            </p>
          ) : null}
          <div className="mt-2 flex flex-col gap-4">
            <button
              type="button"
              onClick={onConfirm}
              disabled={pending || !ready}
              aria-busy={pending || undefined}
              className={cn(primaryButton, danger && "bg-destructive text-primary-foreground")}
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
