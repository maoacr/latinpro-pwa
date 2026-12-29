"use client";

import { cn } from "cn";
import { useRouter } from "next/navigation";
import { AlertDialog } from "radix-ui";
import { useState } from "react";
import { toast } from "sonner";

import { shellCyanText, shellGlass, shellSoftText } from "@/components/app-shell/shell-styles";
import type { ProfileActionResult } from "@/lib/athletes/profile-schema";

import { adminFocus } from "./styles";
import {
  PROFILE_CONFLICT,
  PROFILE_FORBIDDEN,
  PROFILE_NOT_FOUND,
  PROFILE_SERVER_ERROR,
} from "./use-profile-form";

/*
 * "Cancelar cambio" on a "Programado" entry of the "Historial de nivel" (S11; ADR-0036,
 * L56). No artboard: it reuses the designed confirmation of "Cerrar sesión" (glass
 * card, display title, soft description, "Volver" + destructive pill). The dialog stays
 * open with the error when the cancellation fails; on success it closes, shows the
 * toast and refreshes the profile.
 */

export const CANCEL_CHANGE = "Cancelar cambio";
export const CANCEL_CHANGE_TITLE = "¿Cancelar el cambio programado?";
export const SCHEDULED_CANCELLED = "Cambio programado cancelado";

const pill = cn(
  "h-13 w-full cursor-pointer rounded-full text-[0.9375rem] leading-[normal] font-semibold md:w-auto md:min-w-37.5 md:px-6",
  adminFocus,
);

const ERRORS: Partial<Record<ProfileActionResult["status"], string>> = {
  conflict: PROFILE_CONFLICT,
  "not-found": PROFILE_NOT_FOUND,
  forbidden: PROFILE_FORBIDDEN,
};

export function CancelScheduledChange({
  entryId,
  label,
  date,
  action,
}: {
  entryId: string;
  /** "Nivel 5 · Gimnasia artística". */
  label: string;
  /** "1 de marzo de 2999". */
  date: string;
  action: (entryId: string) => Promise<ProfileActionResult>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    if (pending) return;
    setPending(true);
    setError(null);
    let result: ProfileActionResult;
    try {
      result = await action(entryId);
    } catch {
      result = { status: "error" };
    }
    setPending(false);
    if (result.status === "saved") {
      setOpen(false);
      toast.success(SCHEDULED_CANCELLED);
      router.refresh();
      return;
    }
    setError(ERRORS[result.status] ?? PROFILE_SERVER_ERROR);
  }

  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        setOpen(next);
        if (!next) setError(null);
      }}
    >
      <AlertDialog.Trigger
        aria-label={`${CANCEL_CHANGE} ${label} desde ${date}`}
        className={cn(
          "shrink-0 cursor-pointer border-0 bg-transparent p-0 text-[0.9375rem] font-semibold",
          shellCyanText,
          adminFocus,
        )}
      >
        {CANCEL_CHANGE}
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-background/60" />
        <AlertDialog.Content
          className={cn(
            "fixed top-1/2 left-1/2 z-50 w-[calc(100%-2.5rem)] -translate-x-1/2 -translate-y-1/2 rounded-[1.75rem] bg-card/82 p-7 text-foreground md:w-110",
            shellGlass,
          )}
        >
          <AlertDialog.Title className="m-0 font-display text-[1.625rem] leading-[1.1] font-normal uppercase italic">
            {CANCEL_CHANGE_TITLE}
          </AlertDialog.Title>
          <AlertDialog.Description className={cn("m-0 mt-3 text-[0.9375rem] leading-[1.55]", shellSoftText)}>
            {`El cambio a ${label} desde el ${date} se elimina del historial. El nivel actual no cambia.`}
          </AlertDialog.Description>
          {error ? (
            <p role="alert" className="m-0 mt-4 text-[0.9375rem] leading-[1.5] font-semibold">
              {error}
            </p>
          ) : null}
          <div className="mt-6.5 flex flex-col-reverse gap-2.5 md:flex-row md:justify-end md:gap-3">
            <AlertDialog.Cancel
              disabled={pending}
              className={cn(pill, "border border-primary-foreground/18 bg-primary-foreground/6 text-foreground")}
            >
              Volver
            </AlertDialog.Cancel>
            <button
              type="button"
              onClick={() => void confirm()}
              disabled={pending}
              aria-busy={pending || undefined}
              className={cn(pill, "border-0 bg-destructive text-destructive-foreground disabled:opacity-70")}
            >
              {CANCEL_CHANGE}
            </button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
