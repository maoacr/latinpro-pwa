"use client";

import { useRouter } from "next/navigation";
import { type ReactNode, createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";

import { type DeviceState, type DeviceSync, INITIAL_STATE, createDeviceSync } from "@/lib/attendance/device-sync";
import { type KeptPath, keepPage } from "@/lib/attendance/offline-page";
import { type MarkQueue, createIndexedDbQueue, withMemoryFallback } from "@/lib/attendance/queue";
import { type SendMarks, sendMarks } from "@/lib/attendance/sync";

/*
 * Attendance marks of this device (ADR-0027), for the whole area of the coach and the
 * admin: marks made without signal are sent from whatever screen is open when it comes
 * back. The "Asistencia" screens read and save them through `useAttendanceSync`.
 *
 * The context holds the store and never changes. A value that changed while a page is
 * still arriving from the server would make React draw that page twice.
 */

export type { Notice, SaveOutcome } from "@/lib/attendance/device-sync";

type AttendanceSync = DeviceState & { online: boolean } & Pick<DeviceSync, "save" | "retry" | "dismiss">;

const Context = createContext<DeviceSync | null>(null);

function subscribeToConnection(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

export function useAttendanceSync(): AttendanceSync {
  const device = useContext(Context);
  if (!device) throw new Error("useAttendanceSync needs an AttendanceSyncProvider");
  const state = useSyncExternalStore(device.subscribe, device.getState, () => INITIAL_STATE);
  const online = useSyncExternalStore(
    subscribeToConnection,
    () => navigator.onLine,
    () => true,
  );
  return { ...state, online, save: device.save, retry: device.retry, dismiss: device.dismiss };
}

export function AttendanceSyncProvider({
  keptPath,
  queue,
  send = sendMarks,
  children,
}: {
  /** The page of this area that opens without signal. */
  keptPath: KeptPath;
  queue?: MarkQueue;
  send?: SendMarks;
  children: ReactNode;
}) {
  const router = useRouter();
  const [device] = useState(() =>
    createDeviceSync({ queue: queue ?? withMemoryFallback(createIndexedDbQueue()), send }),
  );

  useEffect(() => {
    const keep = () => void keepPage(keptPath);
    return device.start({
      onConnected: keep,
      onSettled: () => {
        router.refresh();
        keep();
      },
    });
  }, [device, keptPath, router]);

  return <Context.Provider value={device}>{children}</Context.Provider>;
}
