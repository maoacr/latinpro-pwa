import type { Metadata } from "next";
import { Suspense } from "react";

import { MyPlan } from "@/components/plans/my-plan";
import { loadMyPlan } from "@/lib/plans/data";
import { athleteSession } from "@/lib/plans/session";

import { cancelPlanChangeAction, changePlanAction } from "./actions";

export const metadata: Metadata = {
  title: "Mi plan",
  robots: { index: false },
};

async function Plan() {
  const session = await athleteSession({ redirectAway: true });
  if (!session) return null;
  const plan = await loadMyPlan(session.supabase, session.userId);
  return (
    <MyPlan
      month={plan.month}
      current={plan.current}
      monthTotalCop={plan.monthTotalCop}
      nextTotalCop={plan.nextTotalCop}
      monthClasses={plan.monthClasses}
      scheduled={plan.scheduled}
      packages={plan.options.packages}
      unitPriceCop={plan.options.unitPriceCop}
      tiers={plan.options.tiers}
      changeAction={changePlanAction}
      cancelAction={cancelPlanChangeAction}
    />
  );
}

/**
 * "Deportista · movil|tablet|escritorio · mi plan [cambio programado]" (S2): her plan
 * this month, the month total, and the direct plan change from next month with its
 * cancellation (ADR-0013, ADR-0036).
 */
export default function MyPlanPage() {
  return (
    <Suspense fallback={null}>
      <Plan />
    </Suspense>
  );
}
