import { cn } from "cn";

import { INACTIVE_TAG } from "@/components/admin/packages/package-list";
import { awardBadge } from "@/components/plans/styles";
import { monthClassesLabel } from "@/lib/payments/first-month";
import { NO_AMOUNT, appliesFromLabel, formatCop, nextTotalLabel, personalizedLabel } from "@/lib/plans/plan-choice";
import type { PlanSummary, PlanView } from "@/lib/plans/plan-summary";
import { scopeLabel } from "@/lib/training/scope";

import { listDivider, rowMeta, rowName, sectionCard } from "./styles";

/*
 * "Paquete" of an athlete in the admin's "Plan y nivel" (ADR-0013): the package she chose,
 * its month and a scheduled change. Read-only, because she is the one who chooses it.
 * No artboard: it follows the rows of "Deportista · … · mi plan cambio programado" with
 * the card of the profile.
 */

export const PACKAGE_LEAD = "Lo elige la deportista desde su cuenta.";
export const NO_CHOICE_BADGE = "Sin elegir";
export const NO_CHOICE = "Todavía no ha elegido paquete";
export const NO_PACKAGE_THIS_MONTH = "Sin paquete este mes";
export const INACTIVE_NOTE = "Ya no se ofrece, pero lo conserva hasta que elija otro.";

/** "Nivel 2 · Gimnasia artística · 2 clases personalizadas". */
function planMeta(plan: PlanView): string {
  return [
    plan.training && scopeLabel(plan.training),
    plan.personalizedQty > 0 ? personalizedLabel(plan.personalizedQty) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** A label, with its badge on the right, over what it says. */
function PlanRow({ label, badge, children }: { label: string; badge?: string; children: React.ReactNode }) {
  return (
    <li className={cn("flex flex-col py-4 first:pt-0 last:pb-0", badge ? "gap-2" : "gap-1", listDivider)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={rowMeta}>{label}</p>
        {badge ? <span className={awardBadge}>{badge}</span> : null}
      </div>
      {children}
    </li>
  );
}

function PlanPackage({ plan, withTotal = false }: { plan: PlanView; withTotal?: boolean }) {
  const meta = planMeta(plan);
  return (
    <>
      <p className={cn(rowName, "break-words")}>
        {plan.name ?? "Paquete no disponible"}
        {plan.active ? null : <span className={cn(rowMeta, "ml-2 inline")}>· {INACTIVE_TAG}</span>}
      </p>
      {meta ? <p className={rowMeta}>{meta}</p> : null}
      {withTotal ? (
        <p className={rowMeta}>Valor mensual: {plan.totalCop === null ? NO_AMOUNT : formatCop(plan.totalCop)}</p>
      ) : null}
      {plan.active ? null : <p className={rowMeta}>{INACTIVE_NOTE}</p>}
    </>
  );
}

/** What she has this month; when she only has a later plan, the classes she was charged. */
function CurrentRow({ plan }: { plan: PlanSummary }) {
  const label = "Este mes";
  if (plan.current) {
    return (
      <PlanRow label={label}>
        <PlanPackage plan={plan.current} />
      </PlanRow>
    );
  }
  if (!plan.scheduled) {
    return (
      <PlanRow label={label} badge={NO_CHOICE_BADGE}>
        <p className={rowName}>{NO_CHOICE}</p>
      </PlanRow>
    );
  }
  return (
    <PlanRow label={label}>
      <p className={rowName}>
        {plan.monthClasses ? monthClassesLabel(plan.monthClasses, plan.month) : NO_PACKAGE_THIS_MONTH}
      </p>
    </PlanRow>
  );
}

export function AthletePlan({ plan }: { plan: PlanSummary }) {
  return (
    <section className={sectionCard} aria-labelledby="paquete-de-la-deportista">
      <h3 id="paquete-de-la-deportista" className="m-0 text-lg leading-[normal] font-bold">
        Paquete
      </h3>
      <p className={cn(rowMeta, "mt-1 mb-6")}>{PACKAGE_LEAD}</p>
      <ul className="m-0 list-none p-0">
        <CurrentRow plan={plan} />
        {plan.monthTotalCop === null ? null : (
          <PlanRow label={plan.charged ? "Total del mes" : "Valor mensual"}>
            <p className={rowName}>{formatCop(plan.monthTotalCop)}</p>
            {plan.nextTotalCop === null ? null : (
              <p className={rowMeta}>{nextTotalLabel(plan.month, plan.nextTotalCop)}</p>
            )}
          </PlanRow>
        )}
        {plan.scheduled ? (
          <PlanRow
            label={plan.current ? "Cambio programado" : "Paquete elegido"}
            badge={appliesFromLabel(plan.scheduled.effectiveMonth)}
          >
            <PlanPackage plan={plan.scheduled} withTotal />
          </PlanRow>
        ) : null}
      </ul>
    </section>
  );
}
