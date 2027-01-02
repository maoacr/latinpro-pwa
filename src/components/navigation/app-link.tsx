"use client";

import Link, { useLinkStatus } from "next/link";

import { useReportPending } from "./use-navigate";

/** In the DOM only while the screen of the link is on its way, so a style can look for it. */
function LinkPending() {
  const { pending } = useLinkStatus();
  useReportPending(pending);
  return pending ? <span hidden data-pending="" /> : null;
}

/**
 * The link of the private areas: it answers the tap at once (log L106). A screen that is already
 * at hand opens with its skeleton and none of this is seen. When there is something to wait for (a
 * filter, a tab, another day, a slow network) the link is marked, with the bar of the shell.
 */
export default function AppLink({ children, ...props }: React.ComponentProps<typeof Link>) {
  return (
    <Link {...props}>
      {children}
      <LinkPending />
    </Link>
  );
}
