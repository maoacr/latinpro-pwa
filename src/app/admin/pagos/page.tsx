import { cn } from "cn";
import { CreditCardIcon } from "lucide-react";
import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "@/components/navigation/app-link";
import { Suspense } from "react";

import { shellCyanText, shellFocus, shellSoftText } from "@/components/app-shell/shell-styles";
import { MonthFilter } from "@/components/admin/payments/month-filter";
import {
  emptyCard,
  emptyTitle,
  filterTrack,
  listCard,
  rowMeta,
  rowTitle,
} from "@/components/payments/styles";
import { secondaryButton } from "@/components/onboarding/styles";
import { PAGE_SIZE } from "@/lib/navigation/shown";
import { type AdminFilters, type AdminTab, adminPaymentsHref, parseAdminFilters, rowDetail } from "@/lib/payments/admin";
import { loadAdminPayments } from "@/lib/payments/admin-data";
import { addMonths, bogotaMonth } from "@/lib/payments/month";
import { createClient } from "@/lib/supabase/server";

import { PaymentsInboxLoading } from "./skeleton";

export const metadata: Metadata = {
  title: "Pagos",
  robots: { index: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const TABS: readonly { tab: AdminTab; label: string }[] = [
  { tab: "to_confirm", label: "Por confirmar" },
  { tab: "confirmed", label: "Confirmados" },
  { tab: "rejected", label: "Rechazados" },
];

const MONTH = new Intl.DateTimeFormat("es-CO", { month: "long", year: "numeric", timeZone: "UTC" });
const monthLabel = (period: string) => {
  const text = MONTH.format(new Date(`${period}T00:00:00Z`)).replace(" de ", " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};

const tabLink = cn(
  "hit-44 flex h-10 min-w-0 flex-1 items-center justify-center rounded-full px-2 md:px-4 type-meta font-semibold text-muted-foreground no-underline aria-[current=page]:bg-primary/40 aria-[current=page]:text-foreground has-data-pending:bg-primary/40 has-data-pending:text-foreground md:flex-none",
  shellFocus,
);

function Filters({ filters }: { filters: AdminFilters }) {
  const current = bogotaMonth();
  const months = Array.from({ length: 13 }, (_, index) => addMonths(current, 1 - index));
  const options = [
    { value: "", label: "Todos los meses", href: adminPaymentsHref(filters, { month: null }) },
    ...months.map((month) => ({
      value: month,
      label: monthLabel(month),
      href: adminPaymentsHref(filters, { month }),
    })),
  ];
  return (
    <>
      <nav aria-label="Estado de los pagos" className={filterTrack}>
        {TABS.map((entry) => (
          <Link
            key={entry.tab}
            href={adminPaymentsHref(filters, { tab: entry.tab, overdue: false })}
            aria-current={!filters.overdue && filters.tab === entry.tab ? "page" : undefined}
            className={tabLink}
          >
            {entry.label}
          </Link>
        ))}
      </nav>
      <div className="flex flex-col gap-3 md:flex-row md:items-end">
        <MonthFilter value={filters.month ?? ""} options={options} />
        <Link
          href={adminPaymentsHref(filters, { overdue: !filters.overdue })}
          aria-current={filters.overdue ? "true" : undefined}
          className={cn(
            "inline-flex min-h-control items-center justify-center rounded-full border border-primary-foreground/18 px-5 type-body font-semibold text-foreground no-underline aria-[current=true]:border-destructive-text/60 aria-[current=true]:bg-destructive/14",
            shellFocus,
          )}
        >
          Vencidos
        </Link>
      </div>
    </>
  );
}

async function Payments({ searchParams }: { searchParams: SearchParams }) {
  await io();
  const filters = parseAdminFilters(await searchParams);
  const client = await createClient();
  const { rows, more } = await loadAdminPayments(client, filters, new Date());
  const inbox = filters.tab === "to_confirm" && !filters.overdue && !filters.month;

  return (
    <>
      <Filters filters={filters} />
      {rows.length === 0 ? (
        <section aria-labelledby="pagos-vacio" className={emptyCard}>
          <CreditCardIcon aria-hidden="true" className={cn("size-8", shellSoftText)} />
          <h2 id="pagos-vacio" className={emptyTitle}>
            {inbox ? "No hay pagos por confirmar" : "No hay pagos en esta lista"}
          </h2>
          {inbox && (
            <p className={cn("m-0 max-w-80 type-body leading-normal", shellSoftText)}>
              Cuando una deportista suba un comprobante, aparecerá aquí.
            </p>
          )}
        </section>
      ) : (
        <ul aria-label="Pagos" className={cn(listCard, "m-0 list-none")}>
          {rows.map((row) => (
            <li
              key={row.key}
              className="flex items-center justify-between gap-3 border-b border-primary-foreground/8 py-row last:border-b-0"
            >
              <span className="min-w-0">
                <span className={cn(rowTitle, "block")}>{row.athleteName}</span>
                <span className={cn(rowMeta, "block")}>{rowDetail(row)}</span>
                {row.reason && <span className={cn(rowMeta, "block")}>Motivo: {row.reason}</span>}
                {row.manual && row.kind === "confirmed" && <span className={cn(rowMeta, "block")}>Pago manual</span>}
              </span>
              <Link
                href={`/admin/pagos/${row.paymentId}`}
                aria-label={`Revisar el pago de ${row.athleteName}`}
                className={cn("hit-44 shrink-0 type-body font-semibold no-underline", shellCyanText, shellFocus)}
              >
                Revisar
              </Link>
            </li>
          ))}
        </ul>
      )}
      {more ? (
        <Link
          href={adminPaymentsHref(filters, { shown: filters.shown + PAGE_SIZE })}
          scroll={false}
          className={cn(secondaryButton, "w-full md:w-fit")}
        >
          Ver más
        </Link>
      ) : null}
    </>
  );
}

/**
 * "Admin · movil|tablet|escritorio · pagos [vacio]" (S4; ADR-0012, L61): receipts to
 * confirm (oldest first), confirmed and rejected payments, a month filter and the
 * overdue payments (ADR-0012: the admin sees overdue payments). "Pagados" of the design
 * is "Confirmados" (ADR-0036).
 */
export default function AdminPaymentsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<PaymentsInboxLoading />}>
      <Payments searchParams={searchParams} />
    </Suspense>
  );
}
