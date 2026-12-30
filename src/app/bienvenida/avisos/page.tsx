import { cn } from "cn";
import type { Metadata } from "next";
import { Suspense } from "react";

import { shellBackground } from "@/components/app-shell/shell-styles";
import { NoticesStep } from "@/components/onboarding/notices-step";
import { OnboardingHeader } from "@/components/onboarding/onboarding-header";
import { ONBOARDING_NOTICES_PATH } from "@/lib/onboarding/paths";
import { requireOnboardingStep } from "@/lib/onboarding/session";

export const metadata: Metadata = {
  title: "Notificaciones",
  robots: { index: false },
};

async function Notices() {
  const { userId } = await requireOnboardingStep(ONBOARDING_NOTICES_PATH);
  return <NoticesStep userId={userId} />;
}

/** Last step of the first login, optional: the notices of the phone (ADR-0039). */
export default function NoticesPage() {
  return (
    <main id="contenido" className={cn("flex min-h-dvh flex-1 flex-col gap-4 p-4 md:gap-6 md:p-6", shellBackground)}>
      <OnboardingHeader />
      <div className="mx-auto w-full md:max-w-150">
        <Suspense fallback={null}>
          <Notices />
        </Suspense>
      </div>
    </main>
  );
}
