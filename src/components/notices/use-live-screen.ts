"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent } from "react";

import { keepLive } from "@/lib/notices/live";

/** Arrives after the screen, and is asked for again if there was no signal. */
const line = () => import("@/lib/notices/line");

/**
 * Brings the screen again when something changes for her, with the notices of the phone on or off
 * (ADR-0039). `mark`: what the bell says now.
 */
export function useLiveScreen(userId: string, mark: string) {
  const router = useRouter();
  const shownMark = useEffectEvent(() => mark);
  const refresh = useEffectEvent(() => router.refresh());

  useEffect(() => {
    const live = keepLive({
      openLine(on) {
        let close: (() => void) | null = null;
        let isClosed = false;
        line().then(
          ({ openLine }) => {
            if (!isClosed) close = openLine(userId, on);
          },
          () => {
            if (!isClosed) on.lost();
          },
        );
        return () => {
          isClosed = true;
          close?.();
        };
      },
      readMark: async () => (await line()).readMark(userId),
      shownMark: () => shownMark(),
      refresh: () => refresh(),
    });
    // The phone showed one: the service worker tells the screens that are open.
    const worker = navigator.serviceWorker;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === "notice") live.look();
    };
    worker?.addEventListener("message", onMessage);
    return () => {
      worker?.removeEventListener("message", onMessage);
      live.stop();
    };
  }, [userId]);
}
