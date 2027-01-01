"use client";

import { LOGIN_PATH } from "@/lib/auth/roles";

import { RetryButton } from "./retry-button";
import { useReturn } from "./use-return";

/** "Reintentar" of the page without data of anybody, which also goes on by itself. */
export function NoSignalRetry() {
  const { state, retry } = useReturn(LOGIN_PATH);
  return <RetryButton state={state} retry={retry} />;
}
