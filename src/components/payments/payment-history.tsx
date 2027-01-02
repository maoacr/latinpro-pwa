"use client";

import { cn } from "cn";
import { useState } from "react";

import { type HistoryFilter, type HistoryRow, historyRows, type PaymentEvent, shortDate } from "@/lib/payments/athlete";

import { note } from "../onboarding/styles";
import { badgeTones, filterButton, filterTrack, listCard, rowMeta, rowTitle } from "./styles";

/*
 * "Deportista · movil|tablet|escritorio · pagos historial" (S3): confirmations and
 * rejections from the payment events, filtered by Todos / Confirmados / Rechazados
 * (ADR-0036: "Confirmado" instead of "Pagado").
 */

const FILTERS: readonly { value: HistoryFilter; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "confirmed", label: "Confirmados" },
  { value: "rejected", label: "Rechazados" },
];

export const NO_HISTORY = "Aún no tienes pagos en esta lista.";

const MONTH = new Intl.DateTimeFormat("es-CO", { month: "long", timeZone: "UTC" });
const monthTitle = (period: string) => {
  const name = MONTH.format(new Date(`${period}T00:00:00Z`));
  return name.charAt(0).toUpperCase() + name.slice(1);
};

function Row({ row }: { row: HistoryRow }) {
  const confirmed = row.kind === "confirmed";
  return (
    <li className="flex items-center justify-between gap-3 border-b border-primary-foreground/8 py-row last:border-b-0">
      <span className="min-w-0">
        <span className={cn(rowTitle, "block")}>{monthTitle(row.period)}</span>
        <span className={cn(rowMeta, "block")}>
          {confirmed ? "Confirmado" : "Rechazado"} el {shortDate(row.at)}
        </span>
      </span>
      <span className={confirmed ? badgeTones.info : badgeTones.rejected}>{confirmed ? "Confirmado" : "Rechazado"}</span>
    </li>
  );
}

export function PaymentHistory({ events }: { events: readonly PaymentEvent[] }) {
  const [filter, setFilter] = useState<HistoryFilter>("all");
  const rows = historyRows(events, filter);
  return (
    <>
      <div role="group" aria-label="Filtrar historial" className={filterTrack}>
        {FILTERS.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={filter === option.value}
            className={filterButton}
            onClick={() => setFilter(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      {rows.length === 0 ? (
        <p className={note}>{NO_HISTORY}</p>
      ) : (
        <ul aria-label="Historial de pagos" className={cn(listCard, "m-0 list-none")}>
          {rows.map((row) => (
            <Row key={row.id} row={row} />
          ))}
        </ul>
      )}
    </>
  );
}
