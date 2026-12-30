"use client";

import { cn } from "cn";
import { useRouter } from "next/navigation";
import { AlertDialog } from "radix-ui";
import { useState } from "react";
import { toast } from "sonner";

import { shellGlass, shellSoftText } from "@/components/app-shell/shell-styles";
import { fieldError, primaryButton, secondaryButton } from "@/components/onboarding/styles";
import type { AdminPaymentResult } from "@/lib/payments/admin-data";

/*
 * Confirmation sheet of the admin payment actions ("pagos confirmar", "pagos rechazar"):
 * title, content, main button and "Cancelar", and the submit that closes it, says it was
 * saved and refreshes the screen. Shared by review-actions and first-month-charge.
 */

const sheet = cn(
  "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2.5rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-[1.75rem] bg-card/90 p-7 text-foreground md:w-120",
  shellGlass,
);
const sheetTitle = "m-0 text-xl leading-[1.25] font-bold";
export const sheetText = cn("m-0 text-[0.9375rem] leading-[1.55]", shellSoftText);

export function useSheetSubmit({
  success,
  errorFor,
  returnHref,
  onSaved,
}: {
  /** Toast text. */
  success: string;
  errorFor: (result: AdminPaymentResult) => string;
  returnHref: string;
  onSaved: () => void;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(call: () => Promise<AdminPaymentResult>) {
    if (pending) return;
    setPending(true);
    setError(null);
    let result: AdminPaymentResult;
    try {
      result = await call();
    } catch {
      result = { status: "error" };
    }
    setPending(false);
    if (result.status === "saved") {
      // Close and clear: in the athlete profile the same button stays for the next open month.
      onSaved();
      toast.success(success);
      router.push(returnHref);
      router.refresh();
      return;
    }
    setError(errorFor(result));
  }
  return { pending, error, setError, submit };
}

export function Sheet({
  trigger,
  title,
  open,
  onOpenChange,
  children,
}: {
  trigger: React.ReactNode;
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Trigger asChild>{trigger}</AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-background/60" />
        <AlertDialog.Content className={sheet}>
          <AlertDialog.Title className={sheetTitle}>{title}</AlertDialog.Title>
          {children}
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

export function SheetButtons({ label, pending, onSubmit }: { label: string; pending: boolean; onSubmit: () => void }) {
  return (
    <div className="mt-2 flex flex-col gap-3">
      <button type="button" className={primaryButton} disabled={pending} aria-busy={pending || undefined} onClick={onSubmit}>
        {label}
      </button>
      <AlertDialog.Cancel className={secondaryButton} disabled={pending}>
        Cancelar
      </AlertDialog.Cancel>
    </div>
  );
}

export function ErrorText({ id, text }: { id?: string; text: string | null }) {
  if (!text) return null;
  return (
    <p id={id} role="alert" className={fieldError}>
      {text}
    </p>
  );
}
