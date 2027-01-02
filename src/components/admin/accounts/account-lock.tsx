"use client";

import { cn } from "cn";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { primaryButton, warningNote } from "@/components/admin/athletes/styles";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  type AccountLock,
  NETWORK_TEXT,
  type UnlockAction,
  type UnlockResult,
  failuresText,
  openTime,
} from "@/lib/auth/account-lock";

/*
 * "Desbloquear" ("Admin · movil|tablet|escritorio · desbloquear cuenta", ADR-0036, L97), the same
 * on the page of an athlete, a coach and an admin and in "Cuentas bloqueadas". The artboard has no
 * hour: here it says until when, and what to do when the lock is the one of a network.
 */

export const UNLOCK = "Desbloquear";
export const UNLOCKED = "Cuenta desbloqueada";
export const ALREADY_OPEN = "La cuenta ya estaba abierta";
export const UNLOCK_TEXT = "Podrá volver a ingresar con su usuario y contraseña actuales.";

const ERRORS: Record<Exclude<UnlockResult["status"], "saved" | "open">, string> = {
  "not-found": "No encontramos esta cuenta.",
  forbidden: "No tienes permiso para desbloquear cuentas.",
  error: "No pudimos desbloquear la cuenta. Inténtalo de nuevo.",
};

export function UnlockButton({
  name,
  networkUntil = null,
  action,
  className,
}: {
  name: string;
  /** The network she tried from is locked too, until this moment. */
  networkUntil?: string | null;
  action: UnlockAction;
  className: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function unlock() {
    if (pending) return;
    setPending(true);
    setError(null);
    const { status } = await action().catch((): UnlockResult => ({ status: "error" }));
    setPending(false);
    if (status !== "saved" && status !== "open") return setError(ERRORS[status]);
    setOpen(false);
    toast.success(status === "saved" ? UNLOCKED : ALREADY_OPEN);
    router.refresh();
  }

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setError(null);
      }}
      trigger={
        <button type="button" aria-label={`${UNLOCK} la cuenta de ${name}`} className={className}>
          {UNLOCK}
        </button>
      }
      title={`¿Desbloquear la cuenta de ${name}?`}
      text={networkUntil ? `${UNLOCK_TEXT} Desde la red que usó, solo a partir de las ${openTime(networkUntil)}.` : UNLOCK_TEXT}
      confirm={UNLOCK}
      pending={pending}
      error={error}
      onConfirm={() => void unlock()}
    />
  );
}

const noteTitle = "m-0 font-bold";

/** What keeps this person from signing in now; nothing when nothing does. */
export function AccountLockNote({ name, lock, action }: { name: string; lock: AccountLock | null; action: UnlockAction }) {
  if (!lock?.account && !lock?.network) return null;
  const { account, network } = lock;
  return (
    <section aria-label="Bloqueo de ingreso" className={cn(warningNote, "flex flex-col gap-3")}>
      {account ? (
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <p className={noteTitle}>Cuenta bloqueada hasta las {openTime(account.until)}</p>
            <p className="m-0">{failuresText(account.failures)}. Se abre sola a esa hora si nadie vuelve a intentarlo.</p>
          </div>
          <UnlockButton
            name={name}
            networkUntil={network?.until}
            action={action}
            className={cn(primaryButton, "w-full shrink-0 md:w-auto")}
          />
        </div>
      ) : null}
      {network ? (
        <div>
          <p className={noteTitle}>La red desde donde intentó ingresar está bloqueada hasta las {openTime(network.until)}</p>
          <p className="m-0">{NETWORK_TEXT}</p>
        </div>
      ) : null}
    </section>
  );
}
