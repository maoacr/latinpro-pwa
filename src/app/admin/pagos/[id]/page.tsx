import { cn } from "cn";
import type { Metadata } from "next";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { shellSoftText } from "@/components/app-shell/shell-styles";
import { FirstMonthChargeButton } from "@/components/admin/payments/first-month-charge";
import { ReviewActions } from "@/components/admin/payments/review-actions";
import { pageLead, secondaryButton } from "@/components/onboarding/styles";
import { PaymentBadge } from "@/components/payments/payment-badge";
import { ReceiptGone } from "@/components/payments/receipt-gone";
import { keyLabel, keyRow, keyValue, listCard, reasonBox } from "@/components/payments/styles";
import { paymentBadge } from "@/lib/payments/athlete";
import { type AdminPayment, loadAdminPayment } from "@/lib/payments/admin-data";
import { loadPaymentSettings, receiptUrl } from "@/lib/payments/athlete-data";
import { adjustmentText } from "@/lib/payments/charge-form";
import { monthClassesLabel } from "@/lib/payments/first-month";
import { formatPriceCop } from "@/lib/catalog/packages-schema";
import { formatCop } from "@/lib/plans/plan-choice";
import { createClient } from "@/lib/supabase/server";

import { adjustChargeAction, confirmManualPaymentAction, confirmPaymentAction, rejectPaymentAction } from "../actions";
import { ReceiptLoading } from "./skeleton";

export const metadata: Metadata = {
  title: "Revisar comprobante",
  robots: { index: false },
};

type Params = Promise<{ id: string }>;

const MONTH = new Intl.DateTimeFormat("es-CO", { month: "long", timeZone: "UTC" });
const DATE = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

type Client = Awaited<ReturnType<typeof createClient>>;

async function Receipt({ payment, client }: { payment: AdminPayment; client: Client }) {
  const box = "flex min-h-60 items-center justify-center rounded-[1.75rem] border border-dashed border-accent/40 bg-primary/14 p-4 text-center";
  if (!payment.receiptPath) {
    return <p className={cn(box, "m-0", shellSoftText)}>Sin comprobante</p>;
  }
  if (payment.receiptDeleted || !(await receiptUrl(client, payment.receiptPath))) {
    return (
      <div className={box}>
        <ReceiptGone deleted={payment.receiptDeleted} />
      </div>
    );
  }
  const href = `/admin/pagos/${payment.id}/recibo`;
  return (
    <section aria-label="Vista del comprobante" className={box}>
      {payment.receiptMimeType === "application/pdf" ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className={secondaryButton}>
          Abrir el comprobante (PDF)
        </a>
      ) : (
        <a href={href} target="_blank" rel="noopener noreferrer" className="block w-full">
          {/* A redirect to a short-lived signed URL of a private bucket. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={href} alt={`Comprobante de ${payment.athleteName}`} className="max-h-[70vh] w-full rounded-[1.25rem] object-contain" />
        </a>
      )}
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className={keyRow}>
      <div className="min-w-0">
        <p className={keyLabel}>{label}</p>
        <p className={keyValue}>{value}</p>
      </div>
    </div>
  );
}

async function Review({ params }: { params: Params }) {
  await io();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const client = await createClient();
  const [payment, settings] = await Promise.all([loadAdminPayment(client, id.data), loadPaymentSettings(client)]);
  if (!payment) notFound();
  const month = MONTH.format(new Date(`${payment.period}T00:00:00Z`));

  return (
    <>
      <p className={cn(pageLead, "mt-0")}>
        {payment.athleteName} · pago de {month}
      </p>
      <PaymentBadge badge={paymentBadge(payment, new Date(), settings.dueDays)} />
      <Receipt payment={payment} client={client} />
      <section aria-label="Datos del pago" className={listCard}>
        <Row label="Monto esperado" value={formatCop(payment.totalCop)} />
        {payment.classesIncluded !== null && (
          <Row label="Clases" value={monthClassesLabel(payment.classesIncluded, payment.period)} />
        )}
        {payment.classesIncluded !== null && payment.plan && (
          <Row label="Paquete" value={`${payment.plan.name} · ${formatCop(payment.plan.priceCop)}`} />
        )}
        <Row label="Referencia" value={payment.transferReference ?? "Sin referencia"} />
        <Row
          label="Fecha del pago"
          value={payment.paidOn ? DATE.format(new Date(`${payment.paidOn}T00:00:00Z`)) : "Sin fecha"}
        />
      </section>
      {payment.status === "pending" && payment.rejectionReason && (
        <p className={reasonBox}>Último rechazo: {payment.rejectionReason}</p>
      )}
      {payment.manual && <p className={reasonBox}>Pago manual: {payment.manualNote}</p>}
      {payment.adjustments.map((adjustment) => (
        <p key={adjustment.id} className={reasonBox}>
          {adjustmentText(adjustment)}
        </p>
      ))}
      {payment.status === "pending" && payment.classesIncluded !== null && (
        <div className="flex">
          <FirstMonthChargeButton
            kind="adjust"
            summary={`Pago de ${month}`}
            current={{ classes: payment.classesIncluded, amountCop: payment.totalCop }}
            plan={payment.plan}
            returnHref={`/admin/pagos/${payment.id}`}
            action={adjustChargeAction.bind(null, payment.chargeId)}
          />
        </div>
      )}
      <ReviewActions
        status={payment.status}
        athleteName={payment.athleteName}
        month={month}
        amount={formatPriceCop(payment.totalCop)}
        returnHref="/admin/pagos"
        confirmAction={confirmPaymentAction.bind(null, payment.id)}
        rejectAction={rejectPaymentAction.bind(null, payment.id)}
        manualAction={confirmManualPaymentAction.bind(null, payment.id)}
      />
    </>
  );
}

/**
 * "Admin · movil|tablet|escritorio · pagos comprobante" (S4; ADR-0012, ADR-0014,
 * ADR-0037, L61): the receipt (signed when opened), the expected amount, the reference
 * and the payment date given by the athlete ("Monto reportado" of the design has no
 * column and is not shown), and the actions confirm, reject and manual payment. A
 * first-month charge also shows its classes, package and adjustments, and can be adjusted
 * while it is pending (P5, ADR-0037 L59).
 */
export default function AdminPaymentPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<ReceiptLoading />}>
      <Review params={params} />
    </Suspense>
  );
}
