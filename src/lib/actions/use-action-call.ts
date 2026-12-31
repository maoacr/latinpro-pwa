"use client";

import { unstable_rethrow } from "next/navigation";
import { useCallback, useLayoutEffect, useState } from "react";

/** The action ended in `redirect()`: Next.js is already opening the next screen. */
function isLeaving(error: unknown): boolean {
  try {
    unstable_rethrow(error);
    return false;
  } catch {
    return true;
  }
}

/**
 * Calls a server action that may end in `redirect()`. In the browser that redirect rejects
 * the action's promise, so a plain `catch` takes a success for a failure.
 *
 * `run` gives the action's result, `failure` when it could not be reached, or `null` when the
 * next screen is on its way: then there is nothing to show and `pending` stays on.
 */
export function useActionCall() {
  const [pending, setPending] = useState(false);

  // Next keeps visited routes alive (Activity): on the next visit the form is ready again.
  useLayoutEffect(() => () => setPending(false), []);

  const run = useCallback(async <Result>(call: () => Promise<Result>, failure: Result): Promise<Result | null> => {
    setPending(true);
    let result: Result;
    try {
      result = await call();
    } catch (error) {
      if (isLeaving(error)) return null;
      result = failure;
    }
    setPending(false);
    return result;
  }, []);

  return { pending, run };
}
