"use client";

import { cn } from "cn";
import { useRouter } from "next/navigation";
import { useState } from "react";

import type { SavePriceResult } from "@/app/admin/paquetes/personalizadas/actions";
import { listDivider, rowMeta, rowName } from "@/components/admin/athletes/styles";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useActionCall } from "@/lib/actions/use-action-call";
import { PACKAGES_PATH, formatPriceCop } from "@/lib/catalog/packages-schema";
import { type BundleErrors, type PriceEffect } from "@/lib/catalog/personalized-prices";
import { personalizedLabel } from "@/lib/plans/plan-choice";

/*
 * Saving a personalized price (log L93). When it changes what somebody pays from the next charge
 * on, the action answers who and saves nothing; this dialog shows it and sends the change again
 * with exactly what was seen. No artboard: the confirmation dialog of the other admin screens.
 */

export const PRICE_SAVE_ERROR = "No pudimos guardar el precio. Inténtalo de nuevo.";

const athletesLabel = (count: number) => (count === 1 ? "1 deportista" : `${count} deportistas`);

export function PriceEffectsDialog({
  effects,
  chargeDay,
  pending,
  onConfirm,
  onClose,
}: {
  effects: readonly PriceEffect[];
  chargeDay: string;
  pending: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const total = effects.reduce((sum, { athletes }) => sum + athletes, 0);
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={`Cambia lo que ${total === 1 ? "paga" : "pagan"} ${athletesLabel(total)}`}
      text={`Desde el cobro del ${chargeDay}, por sus clases personalizadas:`}
      confirm="Guardar cambio"
      pending={pending}
      onConfirm={onConfirm}
    >
      <ul className="m-0 max-h-52 list-none overflow-y-auto p-0" tabIndex={0} aria-label="Quiénes pagan otro precio">
        {effects.map(({ quantity, athletes, fromCop, toCop }) => (
          <li key={quantity} className={cn("flex flex-col gap-1 py-3", listDivider)}>
            <span className={rowName}>{`${personalizedLabel(quantity)} · ${athletesLabel(athletes)}`}</span>
            <span className={rowMeta}>{`De ${formatPriceCop(fromCop)} a ${formatPriceCop(toCop)} al mes`}</span>
          </li>
        ))}
      </ul>
      <p className={rowMeta}>El valor nuevo aparece en su plan. La app les avisa 5 minutos después de guardar, y el celular no muestra valores.</p>
    </ConfirmDialog>
  );
}

/** Sends a price, asks when it reaches somebody and goes back to the list once it is saved. */
export function usePriceChange({
  send,
  chargeDay,
  onInvalid,
}: {
  send: (seen: PriceEffect[] | null) => Promise<SavePriceResult>;
  chargeDay: string;
  onInvalid: (errors: BundleErrors) => void;
}) {
  const router = useRouter();
  const { pending, run } = useActionCall();
  const [error, setError] = useState<string | null>(null);
  const [asked, setAsked] = useState<PriceEffect[] | null>(null);

  async function submit(seen: PriceEffect[] | null) {
    if (pending) return;
    setError(null);
    const result = await run<SavePriceResult>(() => send(seen), { status: "error" });
    if (!result) return;
    if (result.status === "confirm") return setAsked(result.effects);
    setAsked(null);
    if (result.status === "invalid") return onInvalid(result.errors);
    if (result.status === "error") return setError(result.message ?? PRICE_SAVE_ERROR);
    router.push(PACKAGES_PATH);
  }

  return {
    pending,
    error,
    submit: () => void submit(null),
    dialog: asked ? (
      <PriceEffectsDialog
        effects={asked}
        chargeDay={chargeDay}
        pending={pending}
        onConfirm={() => void submit(asked)}
        onClose={() => setAsked(null)}
      />
    ) : null,
  };
}

