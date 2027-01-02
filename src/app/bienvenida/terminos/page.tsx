import { cn } from "cn";
import type { Metadata } from "next";
import { Suspense } from "react";

import { acceptConsentsAction } from "@/app/bienvenida/actions";
import { shellBackground } from "@/components/app-shell/shell-styles";
import { FreshOnVisit } from "@/components/fresh-on-visit";
import { OnboardingHeader } from "@/components/onboarding/onboarding-header";
import { card, pageTitle } from "@/components/onboarding/styles";
import { TermsForm } from "@/components/onboarding/terms-form";
import { loadConsentContext } from "@/lib/onboarding/consent";
import { ONBOARDING_TERMS_PATH } from "@/lib/onboarding/paths";
import { requireOnboardingStep } from "@/lib/onboarding/session";

export const metadata: Metadata = {
  title: "Términos y condiciones",
  robots: { index: false },
};

async function Terms() {
  const { supabase, userId } = await requireOnboardingStep(ONBOARDING_TERMS_PATH);
  const context = await loadConsentContext(supabase, userId);
  return (
    // Next keeps visited screens alive: nothing is ticked from the time before.
    <FreshOnVisit>
      <TermsForm
        isMinor={context.isMinor}
        variant={context.variant}
        documents={context.documents.map(({ kind, version, title, body }) => ({ kind, version, title, body }))}
        guardian={{
          guardians: context.guardians,
          lastGuardian: context.lastGuardian,
          becomesMain: context.becomesMain,
        }}
        seen={context.seen}
        action={acceptConsentsAction}
      />
    </FreshOnVisit>
  );
}

/**
 * "Primer ingreso · … · terminos menor | adulto | nueva version" (S9, ADR-0021): the
 * blocking terms sheet over the blurred "Tu cuenta" screen. Every role sees it on the
 * first login and again when a new version is published.
 */
export default function TermsPage() {
  return (
    <main id="contenido" className={cn("relative isolate flex min-h-dvh flex-1 flex-col", shellBackground)}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 flex flex-col gap-stack p-page blur-[6px]">
        <OnboardingHeader />
        <div className={cn(card, "mx-auto w-full md:max-w-150")}>
          <p className={pageTitle}>Tu cuenta</p>
        </div>
      </div>
      <div aria-hidden="true" className="absolute inset-0 z-0 bg-background/55" />
      <div className="relative z-1 flex flex-1 flex-col justify-end pt-24 md:items-center md:justify-center md:p-page">
        <Suspense fallback={null}>
          <Terms />
        </Suspense>
      </div>
    </main>
  );
}
