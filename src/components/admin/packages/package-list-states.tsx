"use client";

import { cn } from "cn";
import { useEffect, useRef } from "react";

import {
  loadErrorCard,
  loadErrorTitle,
  primaryButton,
  sectionCard,
} from "@/components/admin/athletes/styles";

/*
 * "Admin · … · paquetes" while it loads and when it cannot be read: the skeleton rows
 * of the list card and the designed error card with "Reintentar".
 */

export const LOADING_LABEL = "Cargando";
export const LOAD_ERROR_TITLE = "No pudimos cargar los paquetes";
export const LOAD_ERROR_TEXT = "Revisa tu conexión e inténtalo de nuevo.";

const bar = "rounded-full bg-primary-foreground/8 motion-safe:animate-pulse";

export function PackageListLoading() {
  return (
    <div role="status" aria-label={LOADING_LABEL} className={cn("rounded-3xl p-6", sectionCard)}>
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          className="flex flex-col gap-2 border-b border-primary-foreground/8 py-4 last:border-b-0"
        >
          <div className={cn("h-3.5 w-2/5", bar)} />
          <div className={cn("h-2.5 w-3/5", bar)} />
        </div>
      ))}
    </div>
  );
}

export function PackageListError({ onRetry }: { onRetry: () => void }) {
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
