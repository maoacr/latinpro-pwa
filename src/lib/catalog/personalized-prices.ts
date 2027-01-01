import { z } from "zod";

import { addMonths, bogotaMonth } from "@/lib/payments/month";
import { type PersonalizedTier, personalizedPrice } from "@/lib/payments/pricing";

import { PACKAGES_PATH, PACKAGE_MESSAGES, formatPriceCop } from "./packages-schema";

/*
 * Price of a personalized class and its bundles (ADR-0009, ADR-0037, log L93). Pure rules
 * shared by the forms, the server actions and the lists; the database enforces the same ones
 * (migration 20270114100000). An active bundle always costs less than its classes one by one.
 */

/** A quantity the athlete can choose: the stepper of her plan goes up to 99. */
export const BUNDLE_MIN = 2;
export const BUNDLE_MAX = 99;
/** Ceiling of the unit price: it stops a typo with extra zeros. */
export const UNIT_PRICE_MAX = 1_000_000;

export const UNIT_PRICE_PATH = `${PACKAGES_PATH}/personalizadas/precio`;
export const NEW_BUNDLE_PATH = `${PACKAGES_PATH}/personalizadas/nuevo`;
export const bundlePath = (id: string) => `${PACKAGES_PATH}/personalizadas/${id}`;

export type PersonalizedPrices = {
  unitPriceCop: number;
  /** Every bundle, active or not, by quantity. */
  bundles: PersonalizedTier[];
};

export const bundleName = (quantity: number) => `${quantity} clases personalizadas`;

export const PRICE_MESSAGES = {
  quantityRequired: "Escribe la cantidad de clases.",
  quantityRange: `Escribe un número entre ${BUNDLE_MIN} y ${BUNDLE_MAX}.`,
  unitMax: `El precio puede ser de hasta ${formatPriceCop(UNIT_PRICE_MAX)}.`,
  notFound: "Este paquete ya no existe.",
  notCheaper: "Los precios cambiaron mientras editabas. Revisa que el paquete siga siendo más barato que las clases sueltas.",
} as const;

const digits = (required: string) =>
  z
    .string()
    .transform((raw) => raw.trim())
    .superRefine((raw, ctx) => {
      if (raw === "") ctx.addIssue({ code: "custom", message: required });
      else if (!/^-?\d+$/.test(raw)) ctx.addIssue({ code: "custom", message: PACKAGE_MESSAGES.priceInteger });
      else if (Number(raw) <= 0) ctx.addIssue({ code: "custom", message: PACKAGE_MESSAGES.pricePositive });
    })
    .transform(Number);

const price = digits(PACKAGE_MESSAGES.priceRequired);

const quantity = z
  .string()
  .transform((raw) => raw.trim())
  .superRefine((raw, ctx) => {
    if (raw === "") ctx.addIssue({ code: "custom", message: PRICE_MESSAGES.quantityRequired });
    else if (!/^\d+$/.test(raw) || Number(raw) < BUNDLE_MIN || Number(raw) > BUNDLE_MAX) {
      ctx.addIssue({ code: "custom", message: PRICE_MESSAGES.quantityRange });
    }
  })
  .transform(Number);

export type BundleValues = { quantity: string; priceCop: string; active: boolean };
export type BundleInput = { quantity: number; priceCop: number; active: boolean };
export type BundleErrors = Partial<Record<"quantity" | "priceCop", string>>;

const bundleSchema = z.object({ quantity, priceCop: price, active: z.boolean() });
const unitSchema = z.object({ priceCop: price });

function firstErrors(error: z.ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const { path, message } of error.issues) errors[String(path[0])] ??= message;
  return errors;
}

/** What one bundle saves against the same classes one by one; 0 or less when it does not. */
export const bundleSaving = (unitPriceCop: number, bundle: { quantity: number; priceCop: number }) =>
  unitPriceCop * bundle.quantity - bundle.priceCop;

type Parsed<Input, Errors> = { ok: true; value: Input } | { ok: false; errors: Errors };

/** "Paquete" form: `id` is the bundle being edited, null when it is a new one. */
export function parseBundle(
  values: BundleValues,
  { unitPriceCop, bundles }: PersonalizedPrices,
  id: string | null,
): Parsed<BundleInput, BundleErrors> {
  const parsed = bundleSchema.safeParse(values);
  if (!parsed.success) return { ok: false, errors: firstErrors(parsed.error) };
  const input = parsed.data;

  const same = bundles.find((bundle) => bundle.quantity === input.quantity && bundle.id !== id);
  if (same) return { ok: false, errors: { quantity: duplicateBundleMessage(same) } };
  if (input.active && bundleSaving(unitPriceCop, input) <= 0) {
    const loose = formatPriceCop(unitPriceCop * input.quantity);
    return {
      ok: false,
      errors: { priceCop: `Debe ser menos de ${loose}, lo que valen ${input.quantity} clases sueltas.` },
    };
  }
  return { ok: true, value: input };
}

export function duplicateBundleMessage({ quantity: size, active }: { quantity: number; active: boolean }): string {
  return `Ya existe un paquete de ${bundleName(size)}.${active ? "" : " Está inactivo: edítalo para volver a ofrecerlo."}`;
}

/** Form of the unit price: it cannot leave an active bundle without a saving. */
export function parseUnitPrice(value: string, { bundles }: PersonalizedPrices): Parsed<number, string> {
  const parsed = unitSchema.safeParse({ priceCop: value });
  if (!parsed.success) return { ok: false, errors: firstErrors(parsed.error).priceCop };
  const unitPriceCop = parsed.data.priceCop;
  if (unitPriceCop > UNIT_PRICE_MAX) return { ok: false, errors: PRICE_MESSAGES.unitMax };

  const stuck = bundles.filter((bundle) => bundle.active && bundleSaving(unitPriceCop, bundle) <= 0);
  if (stuck.length > 0) {
    const sizes = new Intl.ListFormat("es", { type: "conjunction" }).format(stuck.map((bundle) => String(bundle.quantity)));
    return {
      ok: false,
      errors:
        stuck.length === 1
          ? `Con ese precio, el paquete de ${sizes} clases no ahorra nada. Primero bájale el precio o desactívalo.`
          : `Con ese precio, los paquetes de ${sizes} clases no ahorran nada. Primero bájales el precio o desactívalos.`,
    };
  }
  return { ok: true, value: unitPriceCop };
}

/** Second line of a bundle in the list: "$160.000 COP · $40.000 cada clase · Ahorra $20.000". */
export function bundleMeta(unitPriceCop: number, bundle: { quantity: number; priceCop: number }): string {
  const parts = [
    `${formatPriceCop(bundle.priceCop)} COP`,
    `${formatPriceCop(Math.round(bundle.priceCop / bundle.quantity))} cada clase`,
  ];
  const saving = bundleSaving(unitPriceCop, bundle);
  if (saving > 0) parts.push(`Ahorra ${formatPriceCop(saving)}`);
  return parts.join(" · ");
}

/** Athletes who will be charged another price for the same classes. */
export type PriceEffect = { quantity: number; athletes: number; fromCop: number; toCop: number };

/** How many athletes have each quantity of classes in the plan of next month. */
export type QuantityCount = { quantity: number; athletes: number };

export function priceEffects(
  counts: readonly QuantityCount[],
  before: PersonalizedPrices,
  after: PersonalizedPrices,
): PriceEffect[] {
  return counts.flatMap(({ quantity: size, athletes }) => {
    const fromCop = personalizedPrice(size, before.unitPriceCop, before.bundles).amountCop;
    const toCop = personalizedPrice(size, after.unitPriceCop, after.bundles).amountCop;
    return fromCop === toCop ? [] : [{ quantity: size, athletes, fromCop, toCop }];
  });
}

/** Sent back with the change, so it is only saved with what the admin saw. */
export const priceEffectsSchema = z
  .array(z.object({ quantity: z.number(), athletes: z.number(), fromCop: z.number(), toCop: z.number() }))
  .max(BUNDLE_MAX);

export function sameEffects(a: readonly PriceEffect[], b: readonly PriceEffect[]): boolean {
  const key = (effects: readonly PriceEffect[]) =>
    effects.map(({ quantity: size, athletes, fromCop, toCop }) => [size, athletes, fromCop, toCop].join()).join(";");
  return key(a) === key(b);
}

const LONG_MONTH = new Intl.DateTimeFormat("es-CO", { month: "long", timeZone: "UTC" });

/** "1 de febrero": the day the next monthly charges are created (ADR-0037). */
export function nextChargeDay(now: Date = new Date()): string {
  return `1 de ${LONG_MONTH.format(new Date(`${addMonths(bogotaMonth(now), 1)}T00:00:00Z`))}`;
}

/** From when a price counts and who is told, for monthly packages and personalized classes alike. */
export function priceNote(chargeDay: string): string {
  return `Los cobros ya creados no cambian. Un precio nuevo cuenta para los que se creen después de guardarlo. Los del próximo mes se crean el ${chargeDay}. A la deportista que pague otro valor, la app le avisa.`;
}
