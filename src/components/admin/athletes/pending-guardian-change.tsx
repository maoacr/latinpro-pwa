"use client";

import { cn } from "cn";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { useActionCall } from "@/lib/actions/use-action-call";
import { formatMoment } from "@/lib/athletes/acceptances";
import { type CancelResult, type PendingChange, outcomeText } from "@/lib/guardians/change";

import { secondaryButton, warningNote } from "./styles";

/** The change of the main guardian that waits, in "Acudientes" of her record, and how to take it back (L102). */

export const CANCEL = "Cancelar cambio";
export const CANCEL_TITLE = "¿Cancelar el cambio de acudiente?";
export const CANCELLED = "Cambio de acudiente cancelado";
export const ALREADY_ACCEPTED = "El nuevo acudiente ya aceptó, así que el cambio está hecho.";
export const CANCEL_ERROR = "No pudimos cancelar el cambio. Inténtalo de nuevo.";

export function PendingGuardianChange({
  change,
  mainName,
  cancelAction,
}: {
  change: PendingChange;
  mainName: string;
  cancelAction: (changeId: string) => Promise<CancelResult>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const { pending, run } = useActionCall();
  const { name, relationship } = change.next;

  async function cancel() {
    setFailed(false);
    const result = await run<CancelResult>(() => cancelAction(change.id), { status: "error" });
    if (!result || result.status === "error") return setFailed(true);
    setOpen(false);
    if (result.status === "cancelled") toast.success(CANCELLED);
    else toast.info(ALREADY_ACCEPTED);
    router.refresh();
  }

  return (
    <div className={cn(warningNote, "mt-3 flex flex-col gap-3")}>
      <div className="flex flex-col gap-2">
        <p className="m-0 font-bold">Cambio pendiente</p>
        <p className="m-0">
          {`${name} (${relationship}) será el acudiente principal cuando acepte los términos en la app de la deportista. ${outcomeText(change)}`}
        </p>
        {/* The hour ends with its own full stop. */}
        <p className="m-0">{`Lo pidió ${change.requestedBy ?? "la academia"} el ${formatMoment(change.requestedAt)}`}</p>
      </div>
      <ConfirmDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          setFailed(false);
        }}
        trigger={
          <button type="button" className={cn(secondaryButton, "w-full md:w-fit")}>
            {CANCEL}
          </button>
        }
        title={CANCEL_TITLE}
        text={`${mainName} sigue como acudiente principal y ${name} ya no podrá aceptar este cambio.`}
        confirm="Sí, cancelar cambio"
        danger
        pending={pending}
        error={failed ? CANCEL_ERROR : null}
        onConfirm={() => void cancel()}
      />
    </div>
  );
}
