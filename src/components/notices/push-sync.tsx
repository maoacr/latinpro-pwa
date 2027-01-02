"use client";

import { useEffect } from "react";

import { saveDeviceAction } from "@/app/notificaciones/actions";
import { pushDevice } from "@/lib/notices/device";

/** Keeps this phone taking notices while she uses the app (ADR-0039). Paints nothing. */
export function PushSync({ userId }: { userId: string }) {
  useEffect(() => {
    void pushDevice.resume(userId, saveDeviceAction);
    const onVisible = () => {
      if (document.visibilityState === "visible") void pushDevice.check(userId);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [userId]);

  return null;
}
