import type { Metadata } from "next";
import { Suspense } from "react";

import { MyPlan } from "@/components/plans/my-plan";
import { loadMyPlan } from "@/lib/plans/data";
import { athleteData } from "@/lib/plans/session";

import { cancelPlanChangeAction, changePlanAction } from "./actions";
import { PlanLoading } from "./skeleton";

export const metadata: Metadata = {
  title: "Mi plan",
  robots: { index: false },
};

async function Plan() {
  const plan = await athleteData(({ supabase, userId }) => loadMyPlan(supabase, userId));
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
    <Suspense fallback={<PlanLoading />}>
      <Plan />
    </Suspense>
  );
}
