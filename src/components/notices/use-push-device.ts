"use client";

import { useSyncExternalStore } from "react";

import { type DeviceState, pushDevice } from "@/lib/notices/device";

export function usePushDevice(): DeviceState {
  return useSyncExternalStore(pushDevice.subscribe, pushDevice.getState, () => "checking");
}
