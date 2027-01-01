"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useState } from "react";

import { ADMIN_ATTENDANCE_PATH, COACH_ATTENDANCE_PATH } from "@/lib/attendance/classes";
import { bogotaTime, momentLabel } from "@/lib/attendance/dates";
import { isOnline } from "@/lib/offline/connection";
import { isOfflinePath } from "@/lib/offline/paths";
import { waitForSignal } from "@/lib/offline/signal";

import { SignalNote } from "./signal-note";

/*
 * Says that there is no signal on the screens that are open, and brings their current data when
 * it is back (ADR-0027). It stays in sight while she scrolls: what she reads may have changed.
 * On the pages that only open without signal it says nothing: they have their own words.
 */

export const NEEDS_SIGNAL = "Para guardar o enviar algo necesitas señal.";

/** Rendered longer ago than this, the page is a copy this device kept. */
const COPY_AGE_MS = 5 * 60 * 1000;

const ATTENDANCE_PATHS = new Set<string>([COACH_ATTENDANCE_PATH, ADMIN_ATTENDANCE_PATH]);

type Lost =
  /** The screen was open when the signal went away: since when. */
  | { kind: "open"; since: string }
  /** The screen is a copy: when it was made. */
  | { kind: "copy"; at: string };

const lostText = (lost: Lost) =>
  lost.kind === "open"
    ? `Sin conexión desde las ${lost.since}. Lo que ves puede haber cambiado.`
    : `Sin conexión. Estos datos son del ${momentLabel(lost.at)} y pueden haber cambiado.`;

/** `renderedAt`: when the server made the page that was loaded. */
export function ConnectionBanner({ renderedAt }: { renderedAt: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [lost, setLost] = useState<Lost | null>(null);

  const refresh = useEffectEvent(() => router.refresh());

  useEffect(() => {
    let stop: (() => void) | null = null;
    const copy: Lost = { kind: "copy", at: renderedAt };
    const isCopy = Date.now() - Date.parse(renderedAt) > COPY_AGE_MS;

    const wait = (found: Lost) => {
      if (stop) return;
      stop = waitForSignal({
        onSilence: () => setLost((current) => current ?? found),
        onReturn: () => {
          stop = null;
          setLost(null);
          refresh();
        },
      });
    };
    const onOffline = () => {
      const found: Lost = { kind: "open", since: bogotaTime(new Date()) };
      setLost((current) => current ?? found);
      wait(found);
    };

    // A copy opens without signal, or with so little that the page did not arrive.
    if (isCopy) wait(copy);
    else if (!isOnline()) wait({ kind: "open", since: bogotaTime(new Date()) });
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("offline", onOffline);
      stop?.();
    };
    // Only how the page arrived counts: a refresh brings a later `renderedAt`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isShown = lost !== null && !isOfflinePath(pathname);
  return (
    <div role="status" className="sticky top-2 z-30 empty:hidden">
      {isShown ? (
        <SignalNote>
          {lostText(lost)}
          {ATTENDANCE_PATHS.has(pathname) ? null : ` ${NEEDS_SIGNAL}`}
        </SignalNote>
      ) : null}
    </div>
  );
}
