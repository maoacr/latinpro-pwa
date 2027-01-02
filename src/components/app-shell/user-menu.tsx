"use client";

import { cn } from "cn";
import Link from "@/components/navigation/app-link";
import { AlertDialog, Dialog } from "radix-ui";
import { useState } from "react";

import { useActionCall } from "@/lib/actions/use-action-call";
import { forgetCopies } from "@/lib/offline/copies";

import { Icon } from "./icons";
import {
  shellAvatar,
  shellDangerText,
  shellFocus,
  shellGlass,
  shellSoftText,
  shellTriggerAvatar,
  shellTriggerIcon,
} from "./shell-styles";

type UserMenuProps = {
  name: string;
  username: string;
  logoutAction: () => Promise<void>;
  /** "Mi cuenta" of the role (ADR-0035). */
  accountHref: string;
  /** "Mis documentos": only who has documents to deliver. */
  documentsHref?: string;
  /** "board": the neutral avatar of the "· movil|tablet|escritorio · *" artboards. */
  trigger?: keyof typeof shellTriggerAvatar;
};

const itemClass = cn(
  "flex h-13 w-full cursor-pointer items-center gap-3 rounded-[0.875rem] border-0 bg-transparent px-4 text-left text-[0.9375rem] leading-[normal] font-semibold",
  shellFocus,
);

const pillClass = cn(
  "h-13 w-full cursor-pointer rounded-full text-[0.9375rem] leading-[normal] font-semibold md:w-auto md:min-w-37.5 md:px-6",
  shellFocus,
);

/** Without signal the server cannot end the session, so what it says is what was done. */
export const LOGOUT_ERROR =
  "No pudimos cerrar la sesión. Borramos lo que este dispositivo guardaba para ver sin señal. Inténtalo de nuevo cuando tengas conexión.";

function ConfirmLogoutButton({ pending }: { pending: boolean }) {
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending || undefined}
      className={cn(
        pillClass,
        "border-0 bg-destructive text-destructive-foreground disabled:opacity-70",
      )}
    >
      Cerrar sesión
    </button>
  );
}

/**
 * "Cerrar sesión" confirmation of the "Cerrar sesion movil/tablet/escritorio" artboards,
 * shared by the user menu and the admin "Más" list.
 */
export function LogoutConfirm({
  open,
  onOpenChange,
  logoutAction,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  logoutAction: () => Promise<void>;
}) {
  const { pending, run } = useActionCall();
  const [failed, setFailed] = useState(false);

  async function logout() {
    setFailed(false);
    // Before asking the server: without signal this is all that can be done (ADR-0027).
    await forgetCopies();
    const result = await run(async () => {
      await logoutAction();
      return "done" as const;
    }, "failed" as const);
    setFailed(result === "failed");
  }

  function change(next: boolean) {
    setFailed(false);
    onOpenChange(next);
  }

  return (
    <AlertDialog.Root open={open} onOpenChange={change}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-background/60" />
        <AlertDialog.Content
          className={cn(
            "fixed top-1/2 left-1/2 z-50 w-[calc(100%-2.5rem)] -translate-x-1/2 -translate-y-1/2 rounded-[1.75rem] bg-card/82 p-7 text-foreground md:w-110",
            shellGlass,
          )}
        >
          <AlertDialog.Title className="m-0 font-display text-[1.625rem] leading-[1.1] font-normal uppercase italic">
            ¿Cerrar sesión?
          </AlertDialog.Title>
          <AlertDialog.Description
            className={cn("m-0 mt-3 text-[0.9375rem] leading-[1.55]", shellSoftText)}
          >
            Tendrás que volver a ingresar con tu usuario para ver tu información.
          </AlertDialog.Description>
          {failed ? (
            <p role="alert" className={cn("m-0 mt-4 text-sm leading-[1.5] font-semibold", shellDangerText)}>
              {LOGOUT_ERROR}
            </p>
          ) : null}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void logout();
            }}
            className="mt-6.5 flex flex-col-reverse gap-2.5 md:flex-row md:justify-end md:gap-3"
          >
            <AlertDialog.Cancel
              className={cn(
                pillClass,
                "border border-primary-foreground/18 bg-primary-foreground/6 text-foreground",
              )}
            >
              Cancelar
            </AlertDialog.Cancel>
            <ConfirmLogoutButton pending={pending} />
          </form>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

/**
 * Header "Menú de usuario" button with the designed menu ("Menu movil": bottom sheet;
 * "Menu tablet/escritorio": panel under the button) and the "Cerrar sesión"
 * confirmation ("Cerrar sesion movil/tablet/escritorio"). The username replaces the
 * email of the design (ADR-0006, ADR-0036).
 */
export function UserMenu({ name, username, logoutAction, accountHref, documentsHref, trigger = "default" }: UserMenuProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <>
      <Dialog.Root open={menuOpen} onOpenChange={setMenuOpen}>
        <Dialog.Trigger
          aria-label="Menú de usuario"
          className={cn("cursor-pointer rounded-full border-0 bg-transparent p-0", shellFocus)}
        >
          <span aria-hidden="true" className={shellTriggerAvatar[trigger]}>
            <Icon name="user" className={shellTriggerIcon[trigger]} />
          </span>
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-background/60 md:bg-transparent" />
          <Dialog.Content
            aria-describedby={undefined}
            className={cn(
              "fixed inset-x-0 bottom-0 z-50 rounded-t-[1.75rem] bg-card/90 px-4 pt-3 pb-7 text-foreground",
              "md:inset-x-auto md:top-21 md:right-6 md:bottom-auto md:w-70 md:rounded-[1.5rem] md:p-2.5",
              "xl:right-8 xl:w-75",
              shellGlass,
            )}
          >
            <Dialog.Title className="sr-only">Menú de usuario</Dialog.Title>
            <div
              aria-hidden="true"
              className="mx-auto mb-3 h-1.25 w-11 rounded-full bg-primary-foreground/30 md:hidden"
            />
            <div className="mb-1.5 flex items-center gap-3 border-b border-primary-foreground/10 px-3.5 pt-3 pb-4">
              <span aria-hidden="true" className={cn(shellAvatar, "size-11")}>
                <Icon name="user" className="size-5.5" />
              </span>
              <div className="min-w-0">
                <p className="m-0 truncate text-[0.9375rem] leading-[normal] font-semibold">
                  {name}
                </p>
                <p className="m-0 mt-0.5 truncate text-[0.8125rem] leading-[normal] font-medium text-muted-foreground">
                  {username}
                </p>
              </div>
            </div>
            <Link
              href={accountHref}
              onClick={() => setMenuOpen(false)}
              className={cn(itemClass, "text-foreground no-underline")}
            >
              <Icon name="user" className="size-5" />
              Mi cuenta
            </Link>
            {documentsHref ? (
              <Link
                href={documentsHref}
                onClick={() => setMenuOpen(false)}
                className={cn(itemClass, "text-foreground no-underline")}
              >
                <Icon name="file" className="size-5" />
                Mis documentos
              </Link>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setConfirmOpen(true);
              }}
              className={cn(itemClass, shellDangerText)}
            >
              <Icon name="logout" className="size-5" />
              Cerrar sesión
            </button>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <LogoutConfirm
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        logoutAction={logoutAction}
      />
    </>
  );
}
