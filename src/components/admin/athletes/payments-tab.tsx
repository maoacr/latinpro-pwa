import { cn } from "cn";
import Link from "next/link";

import { shellFocus } from "@/components/app-shell/shell-styles";
import { ManualPaymentButton } from "@/components/admin/payments/review-actions";
import { note } from "@/components/onboarding/styles";
import { PaymentBadge } from "@/components/payments/payment-badge";
import { listCard, rowMeta, rowTitle } from "@/components/payments/styles";
import { manualPaymentTarget, profilePaymentDetail } from "@/lib/payments/admin";
import type { AdminPaymentResult, ProfilePayment } from "@/lib/payments/admin-data";
import { paymentBadge } from "@/lib/payments/athlete";

/*
 * Pagos tab of "Admin · movil|tablet|escritorio · deportista ficha pagos" (P4b / S4; L61):
 * every month with its status ("Confirmado" instead of the design's "Pagado") and
 * "Registrar pago manual" for the oldest open month (ADR-0037). Each month opens the
 * receipt viewer.
 */

export const NO_PAYMENTS = "Esta deportista todavía no tiene pagos.";

const MONTH = new Intl.DateTimeFormat("es-CO", { month: "long", timeZone: "UTC" });
const monthName = (period: string) => MONTH.format(new Date(`${period}T00:00:00Z`));

export function PaymentsTab({
  payments,
  dueEndDay,
  returnHref,
  manualAction,
}: {
  payments: readonly ProfilePayment[];
  dueEndDay: number;
  returnHref: string;
  /** Bound to the payment of the oldest open month. */
  manualAction: ((note: string) => Promise<AdminPaymentResult>) | null;
}) {
  if (payments.length === 0) return <p className={note}>{NO_PAYMENTS}</p>;
  const target = manualPaymentTarget(payments);
  const now = new Date();
  return (
    <>
      <ul aria-label="Pagos de la deportista" className={cn(listCard, "m-0 list-none")}>
        {payments.map((payment) => (
          <li key={payment.id} className="border-b border-primary-foreground/8 last:border-b-0">
            <Link
              href={`/admin/pagos/${payment.id}`}
              className={cn("flex items-center justify-between gap-4 py-4 text-foreground no-underline", shellFocus)}
            >
              <span className="min-w-0">
                <span className={cn(rowTitle, "block")}>Pago de {monthName(payment.period)}</span>
                <span className={cn(rowMeta, "block")}>{profilePaymentDetail(payment, dueEndDay)}</span>
              </span>
              <PaymentBadge badge={paymentBadge(payment, now, dueEndDay)} />
            </Link>
          </li>
        ))}
      </ul>
      {target && manualAction && (
        <ManualPaymentButton
          block
          returnHref={returnHref}
          manualAction={manualAction}
          summary={`Pago de ${monthName(target.period)}`}
        />
      )}
    </>
  );
}
