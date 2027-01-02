"use client";

import { cn } from "cn";
import Link from "@/components/navigation/app-link";
import { useId, useState } from "react";

import type { SavePriceResult } from "@/app/admin/paquetes/personalizadas/actions";
import { BusyButton, ErrorSummary, Field, FieldGrid, FormActions, ServerAlert, controlA11y } from "@/components/admin/athletes/form-parts";
import { fieldControl, note, pageTitle, secondaryButton, sectionCard } from "@/components/admin/athletes/styles";
import { PACKAGES_PATH } from "@/lib/catalog/packages-schema";
import { type PersonalizedPrices, type PriceEffect, parseUnitPrice, priceNote } from "@/lib/catalog/personalized-prices";

import { usePriceChange } from "./price-change";

/*
 * "Precio por clase" (ADR-0009, log L93): what a personalized class costs without a bundle. No
 * artboard: the form of "Admin · movil|tablet|escritorio · paquete editar".
 */

export const UNIT_PRICE_TITLE = "Precio por clase";
export const UNIT_PRICE_LABEL = "Precio por clase en COP";

export function UnitPriceForm({
  prices,
  chargeDay,
  action,
}: {
  prices: PersonalizedPrices;
  /** "1 de febrero". */
  chargeDay: string;
  action: (value: string, seen: PriceEffect[] | null) => Promise<SavePriceResult>;
}) {
  const id = useId();
  const [value, setValue] = useState(String(prices.unitPriceCop));
  const [error, setError] = useState<string>();
  const [submits, setSubmits] = useState(0);

  function reject(message?: string) {
    setError(message);
    setSubmits((count) => count + 1);
  }

  const change = usePriceChange({
    send: (seen) => action(value, seen),
    chargeDay,
    onInvalid: (errors) => reject(errors.priceCop),
  });

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = parseUnitPrice(value, prices);
    if (!parsed.ok) return reject(parsed.errors);
    setError(undefined);
    change.submit();
  }

  return (
    <form noValidate onSubmit={handleSubmit} aria-labelledby={`${id}-title`} className={cn(sectionCard, "flex flex-col gap-6")}>
      <h2 id={`${id}-title`} className={cn(pageTitle, "text-[1.5rem] md:text-[1.75rem]")}>
        {UNIT_PRICE_TITLE}
      </h2>
      <ErrorSummary
        id={`${id}-summary`}
        items={error ? [{ href: `#${id}-price`, text: `${UNIT_PRICE_LABEL}: ${error}` }] : []}
        version={submits}
      />
      <ServerAlert message={change.error} />
      <FieldGrid>
        <Field
          id={`${id}-price`}
          label={UNIT_PRICE_LABEL}
          required
          error={error}
          hint="Lo que vale cada clase personalizada cuando no hay un paquete de esa cantidad."
        >
          <input
            {...controlA11y(`${id}-price`, { error, hint: true, required: true })}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              setError(undefined);
            }}
            className={fieldControl}
          />
        </Field>
      </FieldGrid>
      <p role="note" className={cn("m-0", note)}>
        {priceNote(chargeDay)}
      </p>
      <FormActions>
        <BusyButton pending={change.pending}>Guardar</BusyButton>
        <Link href={PACKAGES_PATH} className={cn(secondaryButton, "w-full md:w-auto")}>
          Cancelar
        </Link>
      </FormActions>
      {change.dialog}
    </form>
  );
}
