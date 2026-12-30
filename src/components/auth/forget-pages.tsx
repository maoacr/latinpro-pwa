"use client";

import { useEffect } from "react";

import { forgetPages } from "@/lib/attendance/offline-page";

/** On the login screen nobody is signed in: the pages kept for later are deleted (ADR-0027). */
export function ForgetPages() {
  useEffect(() => {
    void forgetPages();
  }, []);
  return null;
}
