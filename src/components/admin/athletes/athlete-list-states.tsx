"use client";

import { cn } from "cn";
import { useEffect, useRef } from "react";

import { loadErrorCard, loadErrorTitle, primaryButton } from "./styles";

/*
 * "Admin · movil|tablet|escritorio · deportistas error carga" artboards (Estados de carga y
 * error): the error card with "Reintentar". The skeletons are in components/loading.
 */

export const LOAD_ERROR_TITLE = "No pudimos cargar esta sección";
export const LOAD_ERROR_TEXT = "Revisa tu conexión e inténtalo de nuevo.";

export function AthleteListError({ onRetry }: { onRetry: () => void }) {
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
