import { cn } from "cn";
import type { Metadata } from "next";
import { Suspense } from "react";

import { completeDataAction, saveDataStepAction } from "@/app/bienvenida/actions";
import { shellBackground } from "@/components/app-shell/shell-styles";
import { DataWizard } from "@/components/onboarding/data-wizard";
import { OnboardingHeader } from "@/components/onboarding/onboarding-header";
import { hasHealthData } from "@/lib/health/health-data";
import { ONBOARDING_DATA_PATH } from "@/lib/onboarding/paths";
import { loadDataContext } from "@/lib/onboarding/personal-data";
import { type StepId, stepsFor } from "@/lib/onboarding/schema";
import { requireOnboardingStep } from "@/lib/onboarding/session";

export const metadata: Metadata = {
  title: "Tus datos",
  robots: { index: false },
};

async function Data() {
  const { supabase, userId } = await requireOnboardingStep(ONBOARDING_DATA_PATH);
  const context = await loadDataContext(supabase, userId);
  const steps = stepsFor(context.isMinor);
  // Resume at the first step whose required data is missing (progress is saved per step). What the
  // academy wrote at registration is not her progress: she reviews it from the start.
  const initialStep: StepId = context.isPreloaded
    ? steps[0]
    : (steps.find((step) => step !== "resumen" && step !== "salud" && !context.complete[step]) ?? "resumen");
  return (
    <DataWizard
      // The academy corrected her mark of minor meanwhile: her steps are others.
      key={String(context.isMinor)}
      isMinor={context.isMinor}
      profile={context.profile}
      mainGuardian={context.guardians.main}
      initialValues={context.values}
      initialSeen={context.seen}
      initialComplete={context.complete}
      initialHealthAnswered={hasHealthData(context.health)}
      initialStep={initialStep}
      saveAction={saveDataStepAction}
      completeAction={completeDataAction}
    />
  );
}

/**
 * "Primer ingreso · … · datos identidad | contacto | acudiente | emergencia | salud |
 * resumen" (S9, ADR-0022): the athlete's personal data after the consent.
 */
export default function DataPage() {
  return (
    <main id="contenido" className={cn("flex min-h-dvh flex-1 flex-col gap-4 p-4 md:gap-6 md:p-6", shellBackground)}>
      <OnboardingHeader />
      <div className="mx-auto w-full md:max-w-150">
        <Suspense fallback={null}>
          <Data />
        </Suspense>
      </div>
    </main>
  );
}
