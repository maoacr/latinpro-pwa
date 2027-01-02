import { cn } from "cn";
import { CopyIcon, UploadIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "@/components/navigation/app-link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { shellFocus } from "@/components/app-shell/shell-styles";
import { ListLoading } from "@/components/loading/screens";
import { pageLead } from "@/components/onboarding/styles";
import { CopyButton } from "@/components/payments/copy-button";
import {
  keyLabel,
  keyRow,
  keyValue,
  listCard,
  rowTitle,
  sectionCard,
  stepIcon,
  stepNumber,
} from "@/components/payments/styles";
import { chargeDetailLabel } from "@/lib/payments/athlete";
import { loadBrebKeys } from "@/lib/payments/athlete-data";
import { formatCop } from "@/lib/plans/plan-choice";

import { type MonthParams, loadMonth } from "../load";

export const metadata: Metadata = {
  title: "Pagar con Bre-B",
  robots: { index: false },
};

async function BrebPay({ params }: { params: MonthParams }) {
  const { supabase, payment, settings, segment } = await loadMonth(params);
  if (payment.status !== "pending") redirect(`/deportista/pagos/${segment}`);
  const keys = await loadBrebKeys(supabase);

  return (
    <>
      <p className={cn(pageLead, "mt-0")}>Usa la llave de la academia en tu app bancaria.</p>
      <section aria-label="Datos para transferir" className={listCard}>
        {keys.map((key) => (
          <div key={key.id} className="border-b border-primary-foreground/8 last:border-b-0">
            <div className={keyRow}>
              <div className="min-w-0">
                <p className={keyLabel}>{key.label ?? "Llave Bre-B"}</p>
                <p className={keyValue}>{key.key}</p>
              </div>
              <CopyButton value={key.key} label="Copiar llave Bre-B" />
            </div>
            {key.accountHolder && (
              <div className={cn(keyRow, "border-t border-primary-foreground/8")}>
                <div className="min-w-0">
                  <p className={keyLabel}>Titular</p>
                  <p className={keyValue}>{key.accountHolder}</p>
                </div>
                <CopyButton value={key.accountHolder} label="Copiar titular" copiedToast="Titular copiado" />
              </div>
            )}
          </div>
        ))}
        <div className={keyRow}>
          <div>
            <p className={keyLabel}>Valor</p>
            <p className={cn(keyLabel, "mt-1")}>{chargeDetailLabel(payment, settings.dueDays)}</p>
          </div>
          <p className={cn(rowTitle, "text-right")}>{formatCop(payment.totalCop)}</p>
        </div>
      </section>

      <ol aria-label="Pasos para pagar" className={cn(sectionCard, "m-0 list-none gap-0 py-2")}>
        <li className={keyRow}>
          <span className={stepNumber}>1</span>
          <span className="flex-1 text-[0.9375rem] leading-[1.45] font-medium">Copia la llave Bre-B de la academia.</span>
          <span className={stepIcon}>
            <CopyIcon aria-hidden="true" className="size-5" />
          </span>
        </li>
        <li className={keyRow}>
          <span className={stepNumber}>2</span>
          <span className="flex-1 text-[0.9375rem] leading-[1.45] font-medium">Haz el pago desde tu app bancaria.</span>
        </li>
        <li className={keyRow}>
          <span className={stepNumber}>3</span>
          <span className="flex-1 text-[0.9375rem] leading-[1.45] font-medium">Sube el comprobante en esta misma app.</span>
          <Link
            href={`/deportista/pagos/${segment}/comprobante`}
            aria-label="Subir comprobante"
            className={cn(stepIcon, shellFocus)}
          >
            <UploadIcon aria-hidden="true" className="size-5" />
          </Link>
        </li>
      </ol>
    </>
  );
}

/**
 * "Deportista · movil|tablet|escritorio · pagos bre-b" (S3; ADR-0034, L60): every active
 * key with its label and copy button, its account holder when set, the amount and the due
 * date, and the three steps (the third opens "Subir comprobante").
 */
export default function BrebPayPage({ params }: { params: MonthParams }) {
  return (
    <Suspense fallback={<ListLoading lead />}>
      <BrebPay params={params} />
    </Suspense>
  );
}
