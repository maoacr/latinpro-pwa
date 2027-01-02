"use client";

import { cn } from "cn";
import { useEffect, useRef } from "react";

import {
  loadErrorCard,
  loadErrorTitle,
  primaryButton,
} from "@/components/admin/athletes/styles";

/*
 * "Admin · … · paquetes" when it cannot be read: the designed error card with "Reintentar".
 */

export const LOAD_ERROR_TITLE = "No pudimos cargar los paquetes";
export const LOAD_ERROR_TEXT = "Revisa tu conexión e inténtalo de nuevo.";

export function PackageListError({ onRetry }: { onRetry: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);

  return (
    <div ref={ref} role="alert" tabIndex={-1} className={cn(loadErrorCard, "outline-none")}>
      <p className={loadErrorTitle}>{LOAD_ERROR_TITLE}</p>
      <p className="m-0 type-meta leading-normal font-medium text-foreground">{LOAD_ERROR_TEXT}</p>
      <button type="button" onClick={onRetry} className={cn(primaryButton, "w-full md:w-fit")}>
        Reintentar
      </button>
    </div>
  );
}
