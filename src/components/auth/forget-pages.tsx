"use client";

import { useEffect } from "react";

import { silenceDevice } from "@/lib/notices/device";
import { forgetCopies, forgetPages } from "@/lib/offline/copies";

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

/** Her session ended and she has to sign in again: only the pages kept for later are deleted. */
export function ForgetCopies() {
  useEffect(() => void forgetCopies(), []);
  return null;
}
