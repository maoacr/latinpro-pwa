"use client";

import { primaryButton } from "@/components/admin/athletes/styles";

import type { useReturn } from "./use-return";

export const STILL_SILENT = "Todavía no hay conexión.";

/** "Reintentar" of the "Sistema · … · offline" artboards. */
export function RetryButton({ state, retry }: Pick<ReturnType<typeof useReturn>, "state" | "retry">) {
  return (
    <div className="flex w-full flex-col items-center gap-3">
      <button
        type="button"
        className={`${primaryButton} w-full md:w-auto`}
        disabled={state === "trying"}
        onClick={() => void retry()}
      >
        Reintentar
      </button>
      <p role="status" className="m-0 type-meta leading-normal font-medium empty:hidden">
        {state === "silent" ? STILL_SILENT : null}
      </p>
    </div>
  );
}
