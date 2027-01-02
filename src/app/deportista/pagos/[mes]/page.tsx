import { cn } from "cn";
import type { Metadata } from "next";
import Link from "@/components/navigation/app-link";
import { Suspense } from "react";

import { DetailLoading } from "@/components/loading/screens";
import { pageLead, primaryButton, secondaryButton } from "@/components/onboarding/styles";
import { PaymentBadge, RejectedBadge } from "@/components/payments/payment-badge";
import { ReceiptGone } from "@/components/payments/receipt-gone";
import {
  amountLarge,
  rowMeta,
  rowTitle,
  sectionCard,
  sectionTitle,
  reasonBox,
  timeline,
  timelineDotDone,
  timelineDotNext,
  timelineItem,
} from "@/components/payments/styles";
import { chargeDetailLabel, dateTime, paymentBadge, shortDate } from "@/lib/payments/athlete";
import { type AthletePayment, loadPaymentEvents, receiptUrl } from "@/lib/payments/athlete-data";
import { formatCop, monthName } from "@/lib/plans/plan-choice";
import { whatsappUrl } from "@/lib/site";

import { type MonthParams, loadMonth } from "./load";

export const metadata: Metadata = {
  title: "Pago",
  robots: { index: false },
};

type Step = { label: string; detail: string | null; done: boolean };

function Timeline({ steps }: { steps: readonly Step[] }) {
  return (
    <ol className={timeline}>
      {steps.map((step) => (
        <li key={step.label} className={timelineItem}>
          <span aria-hidden="true" className={step.done ? timelineDotDone : timelineDotNext} />
          <span className="min-w-0">
            <span className={cn(rowTitle, "block")}>{step.label}</span>
            {step.detail && <span className={cn(rowMeta, "block")}>{step.detail}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

async function Receipt({
  payment,
  segment,
  client,
}: {
  payment: AthletePayment;
  segment: string;
  client: Awaited<ReturnType<typeof loadMonth>>["supabase"];
}) {
  if (!payment.receiptPath) return null;
  // The file can be gone (retention) or unsignable: say so rather than show a dead link.
  if (payment.receiptDeleted || !(await receiptUrl(client, payment.receiptPath))) {
    return (
      <section aria-label="Comprobante enviado" className={sectionCard}>
        <ReceiptGone deleted={payment.receiptDeleted} />
      </section>
    );
  }
  // Signed when opened (./recibo), so the link never points to an expired token.
  const href = `/deportista/pagos/${segment}/recibo`;
  return (
    <section aria-label="Comprobante enviado" className={sectionCard}>
      {payment.receiptMimeType === "application/pdf" ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className={secondaryButton}>
          Comprobante enviado
        </a>
      ) : (
        // A redirect to a short-lived signed URL of a private bucket: next/image cannot
        // optimize or cache it.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={href} alt="Comprobante enviado" className="w-full rounded-[1.25rem] border border-dashed border-accent/40" />
      )}
    </section>
  );
}

async function Payment({ params }: { params: MonthParams }) {
  const { supabase, payment, settings, segment } = await loadMonth(params);
  const month = monthName(payment.period);

  if (payment.status === "pending" && payment.rejectionReason) {
    const events = await loadPaymentEvents(supabase, [payment]);
    const rejected = events.findLast((event) => event.action === "rejected");
    const submitted = events.findLast((event) => event.action === "receipt_submitted");
    return (
      <>
        <p className={cn(pageLead, "mt-0")}>Revisa por qué se rechazó y vuelve a enviarlo.</p>
        <section aria-labelledby="estado-comprobante" className={sectionCard}>
          <div className="flex items-center justify-between gap-4">
            <h2 id="estado-comprobante" className={sectionTitle}>
              Estado del comprobante
            </h2>
            <RejectedBadge />
          </div>
          <Timeline
            steps={[
              { label: "Comprobante enviado", detail: submitted ? shortDate(submitted.at) : null, done: true },
              { label: "Rechazado", detail: rejected ? shortDate(rejected.at) : null, done: false },
            ]}
          />
        </section>
        <p className={reasonBox}>Motivo: {payment.rejectionReason}</p>
        <div className="mt-4 flex flex-col gap-4 md:flex-row">
          <Link href={`/deportista/pagos/${segment}/comprobante`} className={primaryButton}>
            Subir un nuevo comprobante
          </Link>
          <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className={secondaryButton}>
            Contactar a la academia
          </a>
        </div>
      </>
    );
  }

  const steps: Step[] = [
    { label: `Pago de ${month} creado`, detail: chargeDetailLabel(payment, settings.dueDays), done: true },
  ];
  if (payment.submittedAt) steps.push({ label: "Comprobante enviado", detail: dateTime(payment.submittedAt), done: true });
  if (payment.status === "to_confirm") {
    steps.push({ label: "Por confirmar", detail: "La academia revisará tu pago", done: false });
  }
  if (payment.status === "confirmed" && payment.confirmedAt) {
    steps.push({ label: "Confirmado", detail: dateTime(payment.confirmedAt), done: true });
  }

  return (
    <>
      <section aria-label="Resumen del pago" className={cn(sectionCard, "flex-row items-center justify-between")}>
        <PaymentBadge badge={paymentBadge(payment, new Date(), settings.dueDays)} />
        <p className={amountLarge}>{formatCop(payment.totalCop)}</p>
      </section>
      <section aria-labelledby="estado-pago" className={sectionCard}>
        <h2 id="estado-pago" className={sectionTitle}>
          Estado del pago
        </h2>
        <Timeline steps={steps} />
      </section>
      <Receipt payment={payment} segment={segment} client={supabase} />
      {payment.status === "pending" && (
        <Link href={`/deportista/pagos/${segment}/bre-b`} className={cn(primaryButton, "mt-4")}>
          Pagar con Bre-B
        </Link>
      )}
    </>
  );
}

/**
 * "Deportista · movil|tablet|escritorio · pagos detalle | rechazado" (S3; ADR-0012): the
 * payment of one month with its status timeline and the receipt sent (short-lived
 * signed URL, ADR-0014). A rejected payment is back in "Pendiente" (ADR-0036) and shows
 * the reason, "Subir un nuevo comprobante" and "Contactar a la academia" (WhatsApp, L60).
 */
export default function PaymentPage({ params }: { params: MonthParams }) {
  return (
    <Suspense fallback={<DetailLoading lead />}>
      <Payment params={params} />
    </Suspense>
  );
}
