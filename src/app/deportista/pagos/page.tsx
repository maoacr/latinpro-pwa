import { cn } from "cn";
import { CreditCardIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { pageLead, primaryButton, secondaryButton } from "@/components/onboarding/styles";
import { PaymentBadge } from "@/components/payments/payment-badge";
import { emptyCard, emptyTitle, listCard, listRow, rowMeta, rowTitle } from "@/components/payments/styles";
import { shellSoftText } from "@/components/app-shell/shell-styles";
import { paymentBadge } from "@/lib/payments/athlete";
import { loadAthletePayments, loadPaymentSettings } from "@/lib/payments/athlete-data";
import { formatCop, monthName } from "@/lib/plans/plan-choice";
import { athleteSession } from "@/lib/plans/session";

export const metadata: Metadata = {
  title: "Pagos",
  robots: { index: false },
};

const monthSegment = (period: string) => period.slice(0, 7);

async function Payments() {
  const session = await athleteSession({ redirectAway: true });
  if (!session) return null;
  const [payments, settings] = await Promise.all([
    loadAthletePayments(session.supabase),
    loadPaymentSettings(session.supabase),
  ]);

  if (payments.length === 0) {
    return (
      <section className={emptyCard} aria-labelledby="pagos-vacio">
        <CreditCardIcon aria-hidden="true" className={cn("size-8", shellSoftText)} />
        <h2 id="pagos-vacio" className={emptyTitle}>
          Aún no tienes pagos
        </h2>
        <p className={cn("m-0 max-w-72 text-[0.9375rem] leading-[1.55]", shellSoftText)}>
          Tu primer pago aparecerá aquí cuando lo generemos para tu plan.
        </p>
      </section>
    );
  }

  const now = new Date();
  const toPay = payments.find((payment) => payment.status === "pending");
  return (
    <>
      <p className={cn(pageLead, "mt-0")}>Estado de tus pagos mensuales.</p>
      <ul aria-label="Pagos mensuales" className={cn(listCard, "m-0 list-none")}>
        {payments.map((payment) => (
          <li key={payment.id} className="border-b border-primary-foreground/8 last:border-b-0">
            <Link href={`/deportista/pagos/${monthSegment(payment.period)}`} className={cn(listRow, "border-b-0")}>
              <span className="min-w-0">
                <span className={cn(rowTitle, "block")}>Pago de {monthName(payment.period)}</span>
                <span className={cn(rowMeta, "block")}>{formatCop(payment.totalCop)}</span>
              </span>
              <PaymentBadge badge={paymentBadge(payment, now, settings.dueEndDay)} />
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-col gap-4 md:flex-row">
        {toPay && (
          <Link href={`/deportista/pagos/${monthSegment(toPay.period)}/bre-b`} className={primaryButton}>
            Pagar con Bre-B
          </Link>
        )}
        <Link href="/deportista/pagos/historial" className={secondaryButton}>
          Ver historial
        </Link>
      </div>
    </>
  );
}

/**
 * "Deportista · movil|tablet|escritorio · pagos [vacio]" (S3): every monthly payment with
 * its status (ADR-0012; "Confirmado" instead of "Pagado"; a rejected payment is back in
 * "Pendiente"; "Vencido" is a label only, L60), "Pagar con Bre-B" for the oldest pending
 * one and "Ver historial".
 */
export default function PaymentsPage() {
  return (
    <Suspense fallback={null}>
      <Payments />
    </Suspense>
  );
}
