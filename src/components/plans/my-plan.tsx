"use client";

import { cn } from "cn";
import { Loader2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { monthClassesLabel } from "@/lib/payments/first-month";
import type { PersonalizedTier } from "@/lib/payments/pricing";
import {
  NO_AMOUNT,
  type PlanChoiceValues,
  type PlanOption,
  type PlanResult,
  appliesFromLabel,
  formatCop,
  monthName,
  nextTotalLabel,
  personalizedLabel,
} from "@/lib/plans/plan-choice";
import { type TrainingLabelSource, scopeLevelLabel, scopeShortLabel } from "@/lib/training/scope";

import { card, errorCard, errorTitle, note, pageLead, primaryButton, secondaryButton } from "../onboarding/styles";
import { PlanChooser } from "./plan-chooser";
import {
  awardBadge,
  buttonRow,
  confirmCard,
  confirmText,
  confirmTitle,
  optionMeta,
  planDetail,
  planLabel,
  planRow,
  planValue,
  rowLabel,
} from "./styles";

/*
 * "Deportista · movil|tablet|escritorio · mi plan" and "… · mi plan cambio programado"
 * (S2; ADR-0013, ADR-0036, ADR-0037 L57) with the ADR overrides: the change is direct
 * ("Cambiar plan", no "Solicitar cambio de plan") and opens the "Elige tu plan" card; it
 * applies from next month, shown as "Cambio programado" with "Aplica desde el 1 de …"
 * and "Cancelar cambio" (confirmation card). The class usage bar of the design needs
 * attendance (not built yet) and is not shown; "Cargado por el club" is not shown
 * because the athlete chose the plan herself. In her first month, when her plan starts
 * next month, "Plan de este mes" names the classes she was charged (ADR-0037 L59). When a price
 * changed after this month was charged, "Valor mensual" also says the next one (L93).
 */

export const CHANGE_NOTE = "Puedes cambiar tu plan. Se aplica el mes siguiente.";
export const CHANGE_LEAD = "El cambio se aplica el mes siguiente.";
export const CANCEL_ERROR = "No pudimos cancelar el cambio. Inténtalo de nuevo.";
export const NO_PACKAGES = "Aún no tienes paquetes disponibles. La administración te asigna tu modalidad y nivel.";

export type MyPlanView = {
  packageId: string;
  personalizedQty: number;
  effectiveMonth: string;
  name: string | null;
  /** What the package is for; null without the package. */
  training: TrainingLabelSource | null;
  totalCop: number | null;
};

export type MyPlanProps = {
  /** Current month (YYYY-MM-01). */
  month: string;
  current: MyPlanView | null;
  monthTotalCop: number | null;
  /** Total from the next charge on, when it changed; else null. */
  nextTotalCop: number | null;
  /** Classes of her first-month charge; null without one. */
  monthClasses: number | null;
  scheduled: MyPlanView | null;
  packages: readonly PlanOption[];
  unitPriceCop: number;
  tiers: readonly PersonalizedTier[];
  changeAction: (values: PlanChoiceValues) => Promise<PlanResult>;
  cancelAction: () => Promise<{ status: "saved" | "error" }>;
};

const amount = (value: number | null) => (value === null ? NO_AMOUNT : formatCop(value));

/** "Paquete de 8 clases · Nivel 2 · 2 clases personalizadas". */
function planSummary(plan: MyPlanView, withTotal = false): string {
  const parts = [plan.name ?? "Paquete no disponible"];
  if (plan.training) parts.push(scopeShortLabel(plan.training));
  if (plan.personalizedQty > 0) parts.push(personalizedLabel(plan.personalizedQty));
  if (withTotal) parts.push(amount(plan.totalCop));
  return parts.join(" · ");
}

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

export function MyPlan(props: MyPlanProps) {
  const router = useRouter();
  const [changing, setChanging] = useState(false);
  const { current, scheduled, packages } = props;

  if (changing || (!current && !scheduled)) {
    if (!packages.length) return <p className={note}>{NO_PACKAGES}</p>;
    return (
      <PlanChooser
        heading="h2"
        lead={CHANGE_LEAD}
        packages={packages}
        unitPriceCop={props.unitPriceCop}
        tiers={props.tiers}
        month={props.month}
        initial={current}
        submitAction={props.changeAction}
        onBack={current ? () => setChanging(false) : undefined}
        onSaved={() => {
          setChanging(false);
          router.refresh();
        }}
      />
    );
  }

  if (scheduled) return <ScheduledChange {...props} scheduled={scheduled} onDone={() => router.refresh()} />;
  if (!current) return null;

  return (
    <>
      <p className={cn(pageLead, "mt-0")}>Tu paquete y tus clases de este mes.</p>
      <section aria-label="Tu paquete" className={card}>
        <div className="flex min-w-0 flex-col gap-1 py-row">
          <p className={rowLabel}>{current.name ?? "Paquete no disponible"}</p>
          <p className={optionMeta}>
            {[
              current.training?.discipline,
              current.training && scopeLevelLabel(current.training),
              current.personalizedQty > 0 ? personalizedLabel(current.personalizedQty) : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </section>
      <section aria-label="Valor mensual" className={card}>
        <div className="flex min-w-0 flex-col gap-1 py-row">
          <p className={rowLabel}>Valor mensual</p>
          <p className={optionMeta}>{amount(props.monthTotalCop)}</p>
          {props.nextTotalCop === null ? null : (
            <p className={optionMeta}>{nextTotalLabel(props.month, props.nextTotalCop)}</p>
          )}
        </div>
      </section>
      <p role="note" className={note}>
        {CHANGE_NOTE}
      </p>
      <div className="mt-4 flex flex-col gap-stack">
        <button type="button" onClick={() => setChanging(true)} className={cn(secondaryButton, "w-full")}>
          Cambiar plan
        </button>
      </div>
    </>
  );
}

function ScheduledChange({
  month,
  current,
  monthTotalCop,
  monthClasses,
  scheduled,
  cancelAction,
  onDone,
}: MyPlanProps & { scheduled: MyPlanView; onDone: () => void }) {
  const id = useId();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const titleRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (confirming) titleRef.current?.focus();
  }, [confirming]);

  async function cancel() {
    setPending(true);
    setFailed(false);
    try {
      const result = await cancelAction();
      if (result.status === "saved") {
        setConfirming(false);
        onDone();
      } else {
        setFailed(true);
      }
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  const withoutPlan = monthClasses ? monthClassesLabel(monthClasses, month) : "Sin plan este mes";

  return (
    <>
      <section aria-label="Plan de este mes" className={card}>
        <div className={planRow}>
          <span className={planLabel}>Plan de este mes</span>
          <p className={planValue}>{current ? planSummary(current) : withoutPlan}</p>
        </div>
        <div className={planRow}>
          <span className={planLabel}>Total del mes</span>
          <p className={planValue}>{amount(monthTotalCop)}</p>
        </div>
      </section>

      <section aria-labelledby={`${id}-title`} className={card}>
        <div className="flex flex-col gap-2 py-row">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id={`${id}-title`} className={cn(rowLabel, "m-0")}>
              Cambio programado
            </h2>
            <span className={awardBadge}>{appliesFromLabel(scheduled.effectiveMonth)}</span>
          </div>
          <p className={planDetail}>{planSummary(scheduled, true)}</p>
        </div>
        {current ? (
          <button
            type="button"
            aria-expanded={confirming}
            onClick={() => setConfirming(true)}
            className={cn(secondaryButton, "w-full md:w-auto")}
          >
            Cancelar cambio
          </button>
        ) : null}
      </section>

      {confirming && current ? (
        <section
          role="dialog"
          aria-labelledby={`${id}-confirm`}
          aria-describedby={`${id}-confirm-text`}
          className={confirmCard}
        >
          <p id={`${id}-confirm`} ref={titleRef} tabIndex={-1} className={cn(confirmTitle, "outline-none")}>
            ¿Cancelar el cambio de plan?
          </p>
          <p id={`${id}-confirm-text`} className={confirmText}>
            {`Seguirás con ${lowerFirst(planSummary(current))} en ${monthName(scheduled.effectiveMonth)}.`}
          </p>
          {failed ? (
            <div role="alert" className={errorCard}>
              <p className={errorTitle}>{CANCEL_ERROR}</p>
            </div>
          ) : null}
          <div className={cn(buttonRow, "mt-3")}>
            <button
              type="button"
              disabled={pending}
              onClick={cancel}
              className={cn(primaryButton, "w-full md:w-auto")}
            >
              {pending ? <Loader2Icon aria-hidden="true" className="size-5 animate-spin" /> : null}
              Cancelar cambio
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => setConfirming(false)}
              className={cn(secondaryButton, "w-full md:w-auto")}
            >
              Seguir con el cambio
            </button>
          </div>
        </section>
      ) : null}
    </>
  );
}
