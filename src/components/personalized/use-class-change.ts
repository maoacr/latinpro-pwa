"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { type BookingResult, type BookingStatus, bookingMessage } from "@/lib/personalized/classes";

/** What the screen shows is from before: it is read again next to the reason. */
const STALE: ReadonlySet<BookingStatus> = new Set(["changed", "coach_busy", "coach_unavailable"]);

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

  /** `text`: the toast, when it is not always the same. */
  async function send(call: () => Promise<BookingResult>, text = success) {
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
    if (result.status !== "saved") {
      setError(bookingMessage(result.status, noticeHours));
      if (STALE.has(result.status)) router.refresh();
      return;
    }
    toast.success(text);
    onSaved?.();
    router.refresh();
  }

  return { pending, error, setError, send };
}
