"use client";

import { cn } from "cn";
import { useEffect, useRef } from "react";

import { shellCard } from "@/components/app-shell/shell-styles";

import { loadErrorCard, loadErrorTitle, primaryButton } from "./styles";

/*
 * "Admin · movil|tablet|escritorio · deportistas cargando / error carga" artboards
 * (Estados de carga y error): skeleton blocks (2 summary cards on mobile, 4 from
 * tablet, then 4 list rows with a 40 px circle and two bars) and the error card with
 * "Reintentar".
 */

export const LOADING_LABEL = "Cargando";
export const LOAD_ERROR_TITLE = "No pudimos cargar esta sección";
export const LOAD_ERROR_TEXT = "Revisa tu conexión e inténtalo de nuevo.";

const bar = "rounded-full bg-primary-foreground/8 motion-safe:animate-pulse";

export function AthleteListLoading() {
  return (
    <div role="status" aria-label={LOADING_LABEL} className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[0, 1, 2, 3].map((index) => (
          <div
            key={index}
            className={cn(
              "h-24 rounded-[1.25rem] md:h-[6.875rem]",
              index > 1 && "hidden md:block",
              shellCard,
            )}
          />
        ))}
      </div>
      <div className={cn("rounded-3xl p-6", shellCard)}>
        {[0, 1, 2, 3].map((index) => (
          <div
            key={index}
            className="flex items-center gap-4 border-b border-primary-foreground/8 py-4"
          >
            <div className={cn("size-10 shrink-0", bar)} />
            <div className="flex flex-1 flex-col gap-2">
              <div className={cn("h-3.5 w-3/5", bar)} />
              <div className={cn("h-2.5 w-2/5", bar)} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AthleteListError({ onRetry }: { onRetry: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);

  return (
    <div ref={ref} role="alert" tabIndex={-1} className={cn(loadErrorCard, "outline-none")}>
      <p className={loadErrorTitle}>{LOAD_ERROR_TITLE}</p>
      <p className="m-0 text-sm leading-[1.5] font-medium text-foreground">{LOAD_ERROR_TEXT}</p>
      <button type="button" onClick={onRetry} className={cn(primaryButton, "w-full md:w-fit")}>
        Reintentar
      </button>
    </div>
  );
}
