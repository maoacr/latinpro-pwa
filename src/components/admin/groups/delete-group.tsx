"use client";

import { cn } from "cn";
import { useRouter } from "next/navigation";
import { AlertDialog } from "radix-ui";
import { useState } from "react";

import { fieldError, primaryButton, secondaryButton } from "@/components/admin/athletes/styles";
import { shellDangerText, shellGlass } from "@/components/app-shell/shell-styles";
import { type DeleteGroupAction, type DeleteGroupResult, GROUPS_PATH, GROUP_MESSAGES } from "@/lib/groups/schema";

/*
 * "Admin · movil|tablet|escritorio · grupo borrar": destructive confirmation with the
 * number of athletes who lose the class. The artboard has no button that opens it; it is
 * "Borrar grupo" on the edit screen.
 */

export const DELETE_ERROR = "No pudimos borrar el grupo. Inténtalo de nuevo.";
export const DELETE_FORBIDDEN = "No tienes permiso para borrar grupos.";

const ERRORS: Record<Exclude<DeleteGroupResult["status"], "deleted">, string> = {
  "not-found": GROUP_MESSAGES.notFound,
  forbidden: DELETE_FORBIDDEN,
  error: DELETE_ERROR,
};

export function deleteGroupText(athletes: number): string {
  if (athletes === 0) return "No hay deportistas en este grupo. No se puede deshacer.";
  if (athletes === 1) {
    return "Hay 1 deportista en este grupo. Ella dejará de tener esta clase. No se puede deshacer.";
  }
  return `Hay ${athletes} deportistas en este grupo. Ellas dejarán de tener esta clase. No se puede deshacer.`;
}

const dangerButton = "bg-destructive text-primary-foreground";

export function DeleteGroup({
  name,
  athletes,
  action,
}: {
  name: string;
  athletes: number;
  action: DeleteGroupAction;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleOpenChange(next: boolean) {
    if (pending) return;
    setOpen(next);
    setError(null);
  }

  async function handleDelete() {
    if (pending) return;
    setPending(true);
    setError(null);
    let result: DeleteGroupResult;
    try {
      result = await action();
    } catch {
      result = { status: "error" };
    }
    setPending(false);
    if (result.status !== "deleted") return setError(ERRORS[result.status]);
    setOpen(false);
    router.push(GROUPS_PATH);
  }

  return (
    <AlertDialog.Root open={open} onOpenChange={handleOpenChange}>
      <AlertDialog.Trigger asChild>
        <button type="button" className={cn(secondaryButton, shellDangerText, "w-full md:w-auto")}>
          Borrar grupo
        </button>
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-background/60" />
        <AlertDialog.Content
          className={cn(
            "fixed top-1/2 left-1/2 z-50 flex w-[calc(100%-2.5rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-[1.75rem] bg-card/90 p-7 text-foreground md:w-120",
            shellGlass,
          )}
        >
          <AlertDialog.Title className={cn("m-0 text-lg leading-[1.25] font-bold", shellDangerText)}>
            ¿Borrar el grupo {name}?
          </AlertDialog.Title>
          <AlertDialog.Description className="m-0 text-sm leading-[1.5] font-medium text-foreground">
            {deleteGroupText(athletes)}
          </AlertDialog.Description>
          {error ? (
            <p role="alert" className={fieldError}>
              {error}
            </p>
          ) : null}
          <div className="mt-2 flex flex-col gap-4">
            <button
              type="button"
              onClick={handleDelete}
              disabled={pending}
              aria-busy={pending || undefined}
              className={cn(primaryButton, dangerButton)}
            >
              Borrar grupo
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
