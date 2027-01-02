import { cn } from "cn";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { acceptGuardianChangeAction, postponeGuardianChangeAction } from "@/app/bienvenida/actions";
import { shellBackground } from "@/components/app-shell/shell-styles";
import { FreshOnVisit } from "@/components/fresh-on-visit";
import { CHANGE_TITLE } from "@/components/guardians/words";
import { GuardianChangeForm } from "@/components/onboarding/guardian-change-form";
import { OnboardingHeader } from "@/components/onboarding/onboarding-header";
import { homeForRole } from "@/lib/auth/roles";
import { leavesAsEmergency } from "@/lib/guardians/change";
import { loadPendingChange } from "@/lib/guardians/data";
import { loadConsentContext } from "@/lib/onboarding/consent";
import { ONBOARDING_GUARDIAN_PATH } from "@/lib/onboarding/paths";
import { loadContactContext } from "@/lib/onboarding/personal-data";
import { requireOnboardingStep } from "@/lib/onboarding/session";

export const metadata: Metadata = {
  title: CHANGE_TITLE,
  robots: { index: false },
};

async function Change() {
  const { supabase, userId, role } = await requireOnboardingStep(ONBOARDING_GUARDIAN_PATH);
  const [loaded, consent, { emergency }] = await Promise.all([
    loadPendingChange(supabase, userId),
    loadConsentContext(supabase, userId),
    loadContactContext(supabase, userId),
  ]);
  if (!loaded) redirect(homeForRole(role));
  const { prefill, ...change } = loaded;
  return (
    <FreshOnVisit>
      <GuardianChangeForm
        // Another change, or the same one over other data, is another sheet.
        key={JSON.stringify([change.id, consent.seen])}
        change={change}
        prefill={prefill}
        emergencyName={emergency && leavesAsEmergency(change.leaves, emergency) ? emergency.name : null}
        documents={consent.documents.map(({ kind, version, title, body }) => ({ kind, version, title, body }))}
        seen={consent.seen}
        action={acceptGuardianChangeAction}
        laterAction={postponeGuardianChangeAction}
      />
    </FreshOnVisit>
  );
}

/** Another main guardian accepts the terms, when the academy asked for it (ADR-0021, L102). */
export default function GuardianChangePage() {
  return (
    <main id="contenido" className={cn("flex min-h-dvh flex-1 flex-col gap-stack pt-page md:p-page", shellBackground)}>
      <div className="px-4 md:px-0">
        <OnboardingHeader label="Acudientes" />
      </div>
      <div className="flex flex-1 flex-col justify-end md:items-center md:justify-center">
        <Suspense fallback={null}>
          <Change />
        </Suspense>
      </div>
    </main>
  );
}
