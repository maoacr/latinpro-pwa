import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { correctAthleteContactAction } from "@/app/admin/deportistas/actions";
import { ProfileScreenTitle } from "@/components/admin/athletes/athlete-profile";
import { ContactCorrectionForm, type CorrectionData } from "@/components/admin/athletes/contact-form";
import { FormLoading } from "@/components/loading/screens";
import { athleteProfilePath } from "@/lib/athletes/filters";
import { athleteDisplayName } from "@/lib/athletes/profile";
import { loadPendingChange } from "@/lib/guardians/data";
import { type ContactContext, loadContactContext } from "@/lib/onboarding/personal-data";
import { type ContactSection, isContactSection } from "@/lib/onboarding/schema";

import { loadProfile } from "../../load";

export const metadata: Metadata = {
  title: "Corregir datos",
  robots: { index: false },
};

type Params = Promise<{ id: string; seccion: string }>;

/** Null when there is nothing to correct: no main guardian yet, or an adult. */
function correctionData(section: ContactSection, context: ContactContext, isWaiting: boolean): CorrectionData | null {
  const { values, seen, main, isMinor, isComplete } = context;
  switch (section) {
    case "contacto": {
      const hasAddress = isComplete || Boolean(values.contacto.roadType);
      return { section, values: { ...values.contacto, hasAddress }, seen: seen[section] };
    }
    case "acudiente":
      return isMinor && main ? { section, values: values[section], seen: seen[section], main, isWaiting } : null;
    case "emergencia":
      return { section, values: values[section], seen: seen[section] };
  }
}

async function CorrectData({ params }: { params: Params }) {
  const { profile, supabase } = await loadProfile(params);
  const { seccion } = await params;
  if (!isContactSection(seccion)) notFound();
  const [context, change] = await Promise.all([
    loadContactContext(supabase, profile.id),
    loadPendingChange(supabase, profile.id),
  ]);
  const data = correctionData(seccion, context, change !== null);
  const backHref = athleteProfilePath(profile.id);
  // Her record says why there is nothing to correct.
  if (!data || context.isFillingIn) redirect(backHref);
  return (
    <div className="flex flex-col gap-section">
      <ProfileScreenTitle title="Corregir datos" subtitle={athleteDisplayName(profile)} />
      <ContactCorrectionForm
        data={data}
        isComplete={context.isComplete}
        backHref={backHref}
        saveAction={correctAthleteContactAction.bind(null, profile.id, seccion)}
      />
    </div>
  );
}

/** Contact, guardians or emergency contact of an athlete (ADR-0036, L96). */
export default function CorrectDataPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<FormLoading />}>
      <CorrectData params={params} />
    </Suspense>
  );
}
