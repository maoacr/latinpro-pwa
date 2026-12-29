import { cn } from "cn";
import type { Metadata } from "next";
import { Suspense } from "react";

import { choosePlanAction } from "@/app/bienvenida/actions";
import { shellBackground } from "@/components/app-shell/shell-styles";
import { OnboardingHeader } from "@/components/onboarding/onboarding-header";
import { PlanChooser } from "@/components/plans/plan-chooser";
import { ONBOARDING_PLAN_PATH } from "@/lib/onboarding/paths";
import { requireOnboardingStep } from "@/lib/onboarding/session";
import { loadPlanOptions } from "@/lib/plans/data";

export const metadata: Metadata = {
  title: "Elige tu plan",
  robots: { index: false },
};

async function Plan() {
  const { supabase, userId } = await requireOnboardingStep(ONBOARDING_PLAN_PATH);
  const options = await loadPlanOptions(supabase, userId);
  return (
    <PlanChooser
      heading="h1"
      lead="Puedes cambiarlo el mes siguiente desde Mi plan."
      packages={options.packages}
      unitPriceCop={options.unitPriceCop}
      tiers={options.tiers}
      month={options.month}
      submitAction={choosePlanAction}
    />
  );
}

/**
 * "Primer ingreso · movil|tablet|escritorio · elegir plan" (S2, ADR-0013): the athlete's
 * first plan, after her personal data. "Atrás" stays disabled as in the design: the
 * previous steps are done and the gate keeps her here until she chooses.
 */
export default function PlanPage() {
  return (
    <main id="contenido" className={cn("flex min-h-dvh flex-1 flex-col gap-4 p-4 md:gap-6 md:p-6", shellBackground)}>
      <OnboardingHeader />
      <div className="mx-auto w-full md:max-w-150">
        <Suspense fallback={null}>
          <Plan />
        </Suspense>
      </div>
    </main>
  );
}
