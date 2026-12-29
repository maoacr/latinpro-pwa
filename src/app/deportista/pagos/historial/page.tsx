import { cn } from "cn";
import type { Metadata } from "next";
import { Suspense } from "react";

import { pageLead } from "@/components/onboarding/styles";
import { PaymentHistory } from "@/components/payments/payment-history";
import { loadAthletePayments, loadPaymentEvents } from "@/lib/payments/athlete-data";
import { athleteSession } from "@/lib/plans/session";

export const metadata: Metadata = {
  title: "Historial de pagos",
  robots: { index: false },
};

async function History() {
  const session = await athleteSession({ redirectAway: true });
  if (!session) return null;
  const payments = await loadAthletePayments(session.supabase);
  const events = await loadPaymentEvents(session.supabase, payments);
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
    <Suspense fallback={null}>
      <History />
    </Suspense>
  );
}
