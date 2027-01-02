"use client";

import { cn } from "cn";
import Link from "@/components/navigation/app-link";
import { useId, useState } from "react";

import type { SavePriceResult } from "@/app/admin/paquetes/personalizadas/actions";
import { BusyButton, ErrorSummary, Field, FieldGrid, FormActions, ServerAlert, controlA11y } from "@/components/admin/athletes/form-parts";
import { fieldControl, fieldLabel, note, pageTitle, rowMeta, secondaryButton, sectionCard } from "@/components/admin/athletes/styles";
import { Switch } from "@/components/ui/switch";
import { PACKAGES_PATH } from "@/lib/catalog/packages-schema";
import {
  type BundleErrors,
  type BundleValues,
  type PersonalizedPrices,
  type PriceEffect,
  bundleMeta,
  parseBundle,
  priceNote,
} from "@/lib/catalog/personalized-prices";
import type { PersonalizedTier } from "@/lib/payments/pricing";

import { ACTIVE_HINT, ACTIVE_LABEL } from "./package-form";
import { usePriceChange } from "./price-change";

/*
 * A bundle of personalized classes (ADR-0009, ADR-0013 b, log L93), new or existing: how many
 * classes, what they cost together and whether it is offered. No artboard: the form of "Admin ·
 * movil|tablet|escritorio · paquete editar", with what each class costs and what it saves.
 */

export const NEW_BUNDLE_TITLE = "Nuevo paquete de personalizadas";
export const EDIT_BUNDLE_TITLE = "Editar paquete de personalizadas";

const PRICE_HINT = "Escribe el precio de todas las clases juntas. Debe ser menos que comprarlas sueltas.";

const FIELDS = [
  { name: "quantity", label: "Cantidad de clases" },
  { name: "priceCop", label: "Precio en COP" },
] as const;

export function BundleForm({
  bundle,
  prices,
  chargeDay,
  action,
}: {
  /** The bundle being edited, or null when creating one. */
  bundle: PersonalizedTier | null;
  prices: PersonalizedPrices;
  /** "1 de febrero". */
  chargeDay: string;
  action: (values: BundleValues, seen: PriceEffect[] | null) => Promise<SavePriceResult>;
}) {
  const id = useId();
  const [values, setValues] = useState<BundleValues>({
    quantity: bundle ? String(bundle.quantity) : "",
    priceCop: bundle ? String(bundle.priceCop) : "",
    active: bundle?.active ?? true,
  });
  const [errors, setErrors] = useState<BundleErrors>({});
  const [submits, setSubmits] = useState(0);

  function reject(found: BundleErrors) {
    setErrors(found);
    setSubmits((count) => count + 1);
  }

  const change = usePriceChange({ send: (seen) => action(values, seen), chargeDay, onInvalid: reject });
  const parsed = parseBundle(values, prices, bundle?.id ?? null);

  const hasErrors = FIELDS.some(({ name }) => errors[name]);

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!parsed.ok) return reject(parsed.errors);
    setErrors({});
    change.submit();
  }

  return (
    <form noValidate onSubmit={handleSubmit} aria-labelledby={`${id}-title`} className={cn(sectionCard, "flex flex-col gap-6")}>
      <h2 id={`${id}-title`} className={cn(pageTitle, "text-[1.5rem] md:text-[1.75rem]")}>
        {bundle ? EDIT_BUNDLE_TITLE : NEW_BUNDLE_TITLE}
      </h2>
      <ErrorSummary
        id={`${id}-summary`}
        items={FIELDS.flatMap(({ name, label }) =>
          errors[name] ? [{ href: `#${id}-${name}`, text: `${label}: ${errors[name]}` }] : [],
        )}
        version={submits}
      />
      <ServerAlert message={change.error} />
      <div className="flex flex-col gap-3">
        <FieldGrid>
          {FIELDS.map(({ name, label }) => (
            <Field key={name} id={`${id}-${name}`} label={label} required error={errors[name]}>
              <input
                {...controlA11y(`${id}-${name}`, { error: errors[name], required: true })}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={values[name]}
                onChange={(event) => {
                  setValues({ ...values, [name]: event.target.value });
                  setErrors({ ...errors, [name]: undefined });
                }}
                className={fieldControl}
              />
            </Field>
          ))}
        </FieldGrid>
        <p aria-live="polite" className={rowMeta}>
          {parsed.ok ? bundleMeta(prices.unitPriceCop, parsed.value) : hasErrors ? null : PRICE_HINT}
        </p>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="flex flex-col gap-1">
          <label htmlFor={`${id}-active`} className={fieldLabel}>
            {ACTIVE_LABEL}
          </label>
          <span id={`${id}-active-hint`} className="text-xs leading-[1.4] text-muted-foreground">
            {ACTIVE_HINT}
          </span>
        </span>
        <Switch
          id={`${id}-active`}
          checked={values.active}
          onCheckedChange={(active) => {
            setValues({ ...values, active });
            setErrors({ ...errors, priceCop: undefined });
          }}
          aria-describedby={`${id}-active-hint`}
        />
      </div>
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
