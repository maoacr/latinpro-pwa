"use client";

import { cn } from "cn";
import { Loader2Icon, MinusIcon, PlusIcon, SquareCheckIcon } from "lucide-react";
import { useId, useRef, useState } from "react";

import { useActionCall } from "@/lib/actions/use-action-call";
import { bundleMeta } from "@/lib/catalog/personalized-prices";
import { monthClassesLabel } from "@/lib/payments/first-month";
import type { PersonalizedTier } from "@/lib/payments/pricing";
import {
  NO_AMOUNT,
  PERSONALIZED_MAX,
  PERSONALIZED_MIN,
  type PlanChoiceValues,
  type PlanOption,
  type PlanResult,
  formatCop,
  monthName,
  monthTotalCop,
  personalizedLabel,
} from "@/lib/plans/plan-choice";
import { scopeShortLabel } from "@/lib/training/scope";

import { card, errorCard, errorTitle, fieldError, pageLead, pageTitle, primaryButton, secondaryButton } from "../onboarding/styles";
import {
  buttonRow,
  glassRow,
  indicatorChosen,
  indicatorIdle,
  optionButton,
  optionChosen,
  optionIdle,
  optionMeta,
  optionRow,
  optionTitle,
  rowLabel,
  stepButton,
  stepValue,
  switchThumb,
  switchTrack,
  totalAmount,
  totalRow,
} from "./styles";

/*
 * "Primer ingreso · movil|tablet|escritorio · elegir plan" (S2; ADR-0013, ADR-0037 L57):
 * the packages RLS lets her see (active, of her enrollments' modality and level), each
 * with its monthly price (the design's "pendiente de tarifas" placeholder); the
 * "Plan personalizado" switch opens "Clases al mes"; "Total del mes" = package price +
 * personalized price (tier of exactly that quantity, else unit price × quantity). Below the
 * stepper, the price of a class and the bundles with what each one saves (design brief 3.3; the
 * artboard has none). No discipline choice (ADR-0036). Also used by "Mi plan" to change the plan.
 *
 * When the month she joined is charged apart, "Este mes · 5 clases de enero" (or "Mes de
 * ingreso · …" when it is an earlier month) shows that amount and the total says from
 * which month it applies (ADR-0037 L59, L64; no artboard).
 */

export const PLAN_REQUIRED = "Elige un paquete.";
export const PLAN_SERVER_ERROR = "No pudimos guardar tu plan. Inténtalo de nuevo.";
export const PLAN_UNAVAILABLE = "Ese paquete ya no está disponible. Elige otro.";

export type PlanChooserProps = {
  heading: "h1" | "h2";
  lead: string;
  packages: readonly PlanOption[];
  unitPriceCop: number;
  tiers: readonly PersonalizedTier[];
  /** Current month (YYYY-MM-01). */
  month: string;
  initial?: { packageId: string; personalizedQty: number } | null;
  submitAction: (values: PlanChoiceValues) => Promise<PlanResult>;
  /** "Atrás": disabled when there is no previous step (first login). */
  onBack?: () => void;
  onSaved?: () => void;
};

type Problem = "required" | "error" | "unavailable" | null;

export function PlanChooser({
  heading,
  lead,
  packages,
  unitPriceCop,
  tiers,
  month,
  initial,
  submitAction,
  onBack,
  onSaved,
}: PlanChooserProps) {
  const id = useId();
  const groupRef = useRef<HTMLDivElement>(null);
  const [packageId, setPackageId] = useState(initial?.packageId ?? "");
  const [personalized, setPersonalized] = useState((initial?.personalizedQty ?? 0) > 0);
  const [quantity, setQuantity] = useState(Math.max(initial?.personalizedQty ?? 0, PERSONALIZED_MIN));
  const [problem, setProblem] = useState<Problem>(null);
  const { pending, run } = useActionCall();

  const chosen = packages.find((option) => option.id === packageId) ?? null;
  const total = monthTotalCop({
    packagePriceCop: chosen?.priceCop ?? null,
    personalized,
    quantity,
    unitPriceCop,
    tiers,
  });

  async function submit() {
    if (!chosen) {
      setProblem("required");
      groupRef.current?.querySelector<HTMLInputElement>("input")?.focus();
      return;
    }
    setProblem(null);
    const result = await run(() => submitAction({ packageId: chosen.id, personalized, quantity }), { status: "error" });
    if (!result) return;
    if (result.status === "saved") onSaved?.();
    else setProblem(result.status === "unavailable" ? "unavailable" : "error");
  }

  const firstMonth = chosen?.firstMonth ?? null;
  const bundles = tiers.filter((tier) => tier.active).toSorted((a, b) => a.quantity - b.quantity);

  const Heading = heading;
  const errorId = `${id}-error`;
  const switchLabel = `${id}-switch`;
  const switchHint = `${id}-switch-hint`;
  const quantityLabel = `${id}-quantity`;

  return (
    <section aria-labelledby={`${id}-title`} className={card}>
      <div>
        <Heading id={`${id}-title`} className={pageTitle}>
          Elige tu plan
        </Heading>
        <p className={pageLead}>{lead}</p>
      </div>

      {problem === "error" || problem === "unavailable" ? (
        <div role="alert" className={cn(errorCard, "mt-3")}>
          <p className={errorTitle}>{problem === "error" ? PLAN_SERVER_ERROR : PLAN_UNAVAILABLE}</p>
        </div>
      ) : null}

      <div className="mt-4 flex flex-col gap-stack">
        <div
          ref={groupRef}
          role="radiogroup"
          aria-label="Paquete"
          aria-describedby={problem === "required" ? errorId : undefined}
          aria-invalid={problem === "required" || undefined}
          className="flex flex-col gap-stack"
        >
          {packages.map((option) => {
            const selected = option.id === packageId;
            const nameId = `${id}-${option.id}-name`;
            const metaId = `${id}-${option.id}-meta`;
            return (
              <label key={option.id} className={cn(optionRow, selected ? optionChosen : optionIdle)}>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span id={nameId} className={optionTitle}>
                    {option.name}
                  </span>
                  <span id={metaId} className={optionMeta}>
                    {`${formatCop(option.priceCop)} por mes · ${scopeShortLabel(option)}`}
                  </span>
                </span>
                <input
                  type="radio"
                  name={`${id}-package`}
                  value={option.id}
                  checked={selected}
                  onChange={() => {
                    setPackageId(option.id);
                    if (problem === "required") setProblem(null);
                  }}
                  aria-labelledby={nameId}
                  aria-describedby={metaId}
                  className="sr-only"
                />
                {selected ? (
                  <span aria-hidden="true" className={indicatorChosen}>
                    <SquareCheckIcon className="size-3.5" strokeWidth={2.5} />
                  </span>
                ) : (
                  <span aria-hidden="true" className={indicatorIdle} />
                )}
              </label>
            );
          })}
        </div>
        {problem === "required" ? (
          <p id={errorId} role="alert" className={fieldError}>
            {PLAN_REQUIRED}
          </p>
        ) : null}

        <div className={glassRow}>
          <span className="flex min-w-0 flex-col gap-0.5">
            <span id={switchLabel} className={optionTitle}>
              Plan personalizado
            </span>
            <span id={switchHint} className={optionMeta}>
              Elige cuántas clases al mes
            </span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={personalized}
            aria-labelledby={switchLabel}
            aria-describedby={switchHint}
            onClick={() => setPersonalized((on) => !on)}
            className={switchTrack}
          >
            <span aria-hidden="true" className={cn(switchThumb, personalized && "translate-x-5")} />
          </button>
        </div>

        {personalized ? (
          <div role="group" aria-labelledby={quantityLabel} className={glassRow}>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span id={quantityLabel} className={rowLabel}>
                Clases al mes
              </span>
              <span className={optionMeta}>{`${formatCop(unitPriceCop)} cada clase`}</span>
            </span>
            <div className="flex shrink-0 items-center gap-3">
              <button
                type="button"
                aria-label="Quitar una clase"
                disabled={quantity <= PERSONALIZED_MIN}
                onClick={() => setQuantity((value) => Math.max(PERSONALIZED_MIN, value - 1))}
                className={stepButton}
              >
                <MinusIcon aria-hidden="true" className="size-4.5" />
              </button>
              <span data-testid="plan-quantity" aria-live="polite" className={stepValue}>
                {quantity}
              </span>
              <button
                type="button"
                aria-label="Agregar una clase"
                disabled={quantity >= PERSONALIZED_MAX}
                onClick={() => setQuantity((value) => Math.min(PERSONALIZED_MAX, value + 1))}
                className={stepButton}
              >
                <PlusIcon aria-hidden="true" className="size-4.5" />
              </button>
            </div>
          </div>
        ) : null}

        {personalized && bundles.length > 0 ? (
          <div role="group" aria-label="Paquetes de clases personalizadas" className="flex flex-col gap-stack">
            {bundles.map((bundle) => {
              const selected = bundle.quantity === quantity;
              return (
                <button
                  key={bundle.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setQuantity(bundle.quantity)}
                  className={cn(optionRow, optionButton, selected ? optionChosen : optionIdle)}
                >
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className={optionTitle}>{personalizedLabel(bundle.quantity)}</span>
                    <span className={optionMeta}>{bundleMeta(unitPriceCop, bundle)}</span>
                  </span>
                  {selected ? (
                    <span aria-hidden="true" className={indicatorChosen}>
                      <SquareCheckIcon className="size-3.5" strokeWidth={2.5} />
                    </span>
                  ) : (
                    <span aria-hidden="true" className={indicatorIdle} />
                  )}
                </button>
              );
            })}
          </div>
        ) : null}

        {firstMonth ? (
          <div data-testid="plan-first-month" aria-live="polite" className={totalRow}>
            <p className={rowLabel}>
              {`${firstMonth.period === month ? "Este mes" : "Mes de ingreso"} · ${monthClassesLabel(firstMonth.classes, firstMonth.period)}`}
            </p>
            <p className={totalAmount}>{formatCop(firstMonth.amountCop)}</p>
          </div>
        ) : null}

        <div className={totalRow}>
          <p className={rowLabel}>
            {firstMonth ? `Total del mes desde ${monthName(firstMonth.planFrom)}` : "Total del mes"}
          </p>
          <p data-testid="plan-total" aria-live="polite" className={totalAmount}>
            {total === null ? NO_AMOUNT : formatCop(total)}
          </p>
        </div>
      </div>

      <div className={cn(buttonRow, "mt-3")}>
        <button
          type="button"
          disabled={!onBack || pending}
          onClick={onBack}
          className={cn(secondaryButton, "w-full disabled:cursor-default md:w-auto")}
        >
          Atrás
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={submit}
          className={cn(primaryButton, "w-full md:w-auto")}
        >
          {pending ? <Loader2Icon aria-hidden="true" className="size-5 animate-spin" /> : null}
          Continuar
        </button>
      </div>
    </section>
  );
}
