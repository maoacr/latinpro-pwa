import { cn } from "cn";
import type { Metadata } from "next";
import { Suspense } from "react";

import { FilteredListLoading } from "@/components/loading/screens";
import { pageLead } from "@/components/onboarding/styles";
import { PaymentHistory } from "@/components/payments/payment-history";
import { loadAthletePayments, loadPaymentEvents } from "@/lib/payments/athlete-data";
import { athleteData } from "@/lib/plans/session";

export const metadata: Metadata = {
  title: "Historial de pagos",
  robots: { index: false },
};

async function History() {
  const events = await athleteData(async ({ supabase }) =>
    loadPaymentEvents(supabase, await loadAthletePayments(supabase)),
  );
  return (
    <>
      <p className={cn(pageLead, "mt-0")}>Tus pagos anteriores.</p>
      <PaymentHistory events={events} />
    </>
  );
}

/** "Deportista · movil|tablet|escritorio · pagos historial" (S3). */
export default function PaymentHistoryPage() {
  return (
    <Suspense fallback={<FilteredListLoading tabs={3} lead />}>
      <History />
    </Suspense>
  );
}
