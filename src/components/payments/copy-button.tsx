"use client";

import { CheckIcon, CopyIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { copyButton } from "./styles";

export const COPIED_TOAST = "Llave copiada";
export const COPY_ERROR = "No pudimos copiar. Cópiala a mano.";

/**
 * Copy icon button of ADR-0034: one tap copies the value; the icon changes to a check
 * and a toast confirms ("Llave copiada" for a key).
 */
export function CopyButton({
  value,
  label,
  copiedToast = COPIED_TOAST,
}: {
  value: string;
  label: string;
  copiedToast?: string;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(copiedToast);
    } catch {
      toast.error(COPY_ERROR);
    }
  }

  return (
    <button type="button" aria-label={label} className={copyButton} onClick={copy}>
      {copied ? <CheckIcon aria-hidden="true" className="size-4.5" /> : <CopyIcon aria-hidden="true" className="size-4.5" />}
    </button>
  );
}
