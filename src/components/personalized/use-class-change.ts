"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { type BookingResult, bookingMessage } from "@/lib/personalized/classes";

/** Sends a change of one class: says it was saved and reads the screen again, or keeps the reason why not. */
export function useClassChange({
  success,
  noticeHours,
  onSaved,
}: {
  /** Toast text. */
  success: string;
  noticeHours: number;
  onSaved?: () => void;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(call: () => Promise<BookingResult>) {
    if (pending) return;
    setPending(true);
    setError(null);
    let result: BookingResult;
    try {
      result = await call();
    } catch {
      result = { status: "error" };
    }
    setPending(false);
    if (result.status !== "saved") return setError(bookingMessage(result.status, noticeHours));
    toast.success(success);
    onSaved?.();
    router.refresh();
  }

  return { pending, error, setError, send };
}
