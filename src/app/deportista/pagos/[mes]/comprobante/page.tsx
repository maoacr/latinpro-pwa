import { cn } from "cn";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { FormLoading } from "@/components/loading/screens";
import { pageLead } from "@/components/onboarding/styles";
import { ReceiptUpload } from "@/components/payments/receipt-upload";
import { bogotaToday } from "@/lib/payments/athlete";

import { submitReceiptAction } from "../../actions";
import { type MonthParams, loadMonth } from "../load";

export const metadata: Metadata = {
  title: "Subir comprobante",
  robots: { index: false },
};

async function Upload({ params }: { params: MonthParams }) {
  const { userId, payment, settings, segment } = await loadMonth(params);
  if (payment.status !== "pending") redirect(`/deportista/pagos/${segment}`);
  return (
    <>
      <p className={cn(pageLead, "mt-0")}>Revisaremos el comprobante y te avisaremos.</p>
      <ReceiptUpload
        userId={userId}
        period={payment.period}
        amountCop={payment.totalCop}
        maxBytes={settings.receiptMaxBytes}
        today={bogotaToday()}
        submitAction={submitReceiptAction}
      />
    </>
  );
}

/** "Deportista · movil|tablet|escritorio · pagos subir comprobante" (S3; ADR-0014, L60). */
export default function UploadReceiptPage({ params }: { params: MonthParams }) {
  return (
    <Suspense fallback={<FormLoading fields={3} />}>
      <Upload params={params} />
    </Suspense>
  );
}
