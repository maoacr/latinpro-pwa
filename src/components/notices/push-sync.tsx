"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { saveDeviceAction } from "@/app/notificaciones/actions";
import { pushDevice } from "@/lib/notices/device";

/**
 * Keeps this phone taking notices while she uses the app, and the bell up to date when one
 * arrives with the app open (ADR-0039). Paints nothing.
 */
export function PushSync({ userId }: { userId: string }) {
  const router = useRouter();

  useEffect(() => {
    void pushDevice.resume(userId, saveDeviceAction);
    const onVisible = () => {
      if (document.visibilityState === "visible") void pushDevice.check(userId);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [userId]);

  useEffect(() => {
    const worker = navigator.serviceWorker;
    if (!worker) return;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === "notice") router.refresh();
    };
    worker.addEventListener("message", onMessage);
    return () => worker.removeEventListener("message", onMessage);
  }, [router]);

  return null;
}
