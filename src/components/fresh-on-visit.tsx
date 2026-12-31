"use client";

import { Fragment, useLayoutEffect, useState } from "react";

/**
 * Next keeps the screens somebody leaves alive (Activity), with everything they held. Inside
 * this, each visit starts from zero: without the card, the values or the errors of the one
 * before.
 */
export function FreshOnVisit({ children }: { children: React.ReactNode }) {
  const [visit, setVisit] = useState(0);
  // The cleanup also runs when the screen is hidden, not only when it goes away.
  useLayoutEffect(() => () => setVisit((count) => count + 1), []);
  return <Fragment key={visit}>{children}</Fragment>;
}
