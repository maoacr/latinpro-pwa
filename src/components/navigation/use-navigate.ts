"use client";

import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";

import { startNavigation } from "@/lib/navigation/pending";

/** While `pending`, the shell says that something is on its way. */
export function useReportPending(pending: boolean) {
  useEffect(() => (pending ? startNavigation() : undefined), [pending]);
}

/** Opens a screen from something that is not a link, with the same answer to the tap as a link. */
export function useNavigate() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  useReportPending(pending);
  return { pending, push: (href: string) => startTransition(() => router.push(href)) };
}
