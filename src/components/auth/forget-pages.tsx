"use client";

import { useEffect } from "react";

import { forgetPages } from "@/lib/attendance/offline-page";
import { silenceDevice } from "@/lib/notices/device";

/**
 * On the login screen nobody is signed in: the pages kept for later are deleted (ADR-0027)
 * and this phone takes no more notices (ADR-0039).
 */
export function ForgetPages() {
  useEffect(() => {
    void forgetPages();
    void silenceDevice();
  }, []);
  return null;
}
