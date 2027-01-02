"use client";

import { useFormStatus } from "react-dom";

import { useReportPending } from "./use-navigate";

/** Inside a search form (`next/form`): the shell says that the results are on their way. */
export function FormPending() {
  useReportPending(useFormStatus().pending);
  return null;
}
