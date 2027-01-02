import { cn } from "cn";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { answerImageUseAction, postponeImageUseAction } from "@/app/bienvenida/actions";
import { shellBackground } from "@/components/app-shell/shell-styles";
import { FreshOnVisit } from "@/components/fresh-on-visit";
import { IMAGE_TITLE } from "@/components/image-use/words";
import { ImageUseForm } from "@/components/onboarding/image-use-form";
import { OnboardingHeader } from "@/components/onboarding/onboarding-header";
import { homeForRole } from "@/lib/auth/roles";
import { askAgainReason } from "@/lib/image-use/answer";
import { loadImageUse } from "@/lib/image-use/data";
import { ONBOARDING_IMAGE_PATH } from "@/lib/onboarding/paths";
import { requireOnboardingStep } from "@/lib/onboarding/session";

export const metadata: Metadata = {
  title: IMAGE_TITLE,
  robots: { index: false },
};

async function Question() {
  const { supabase, userId, role } = await requireOnboardingStep(ONBOARDING_IMAGE_PATH);
  const use = await loadImageUse(supabase, userId);
  if (!use.document || use.answeredBy === "academy") redirect(homeForRole(role));
  return (
    <FreshOnVisit>
      <ImageUseForm
        // A text published meanwhile is another question.
        key={use.document.id}
        answeredBy={use.answeredBy}
        guardian={use.guardian}
        document={use.document}
        reason={askAgainReason(use)}
        action={answerImageUseAction}
        laterAction={postponeImageUseAction}
      />
    </FreshOnVisit>
  );
}

/** Permission to publish her photos and videos (ADR-0040), after the terms and apart from them. */
export default function ImageUsePage() {
  return (
    <main id="contenido" className={cn("flex min-h-dvh flex-1 flex-col gap-stack pt-page md:p-page", shellBackground)}>
      <div className="px-4 md:px-0">
        <OnboardingHeader />
      </div>
      <div className="flex flex-1 flex-col justify-end md:items-center md:justify-center">
        <Suspense fallback={null}>
          <Question />
        </Suspense>
      </div>
    </main>
  );
}
