"use client";

import { type ComponentPropsWithoutRef, useLayoutEffect, useRef } from "react";

type SegmentTrackProps = ComponentPropsWithoutRef<"div"> & {
  as?: "div" | "ul";
  /** What is open now: the track moves when it changes, and not on every render. */
  current: string | undefined;
};

/**
 * Track of a segmented bar that slides sideways when it does not fit. It opens with the current
 * item in the middle, so on a phone the last ones do not stay out of sight. It moves only the
 * bar: `scrollIntoView` would also move the page.
 */
export function SegmentTrack({ as: Tag = "div", current, ...props }: SegmentTrackProps) {
  const ref = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const track = ref.current;
    const item = track?.querySelector("[aria-current]");
    if (!track || !item) return;
    const bar = track.getBoundingClientRect();
    const box = item.getBoundingClientRect();
    track.scrollLeft += box.left + box.width / 2 - (bar.left + bar.width / 2);
  }, [current]);

  return <Tag ref={ref as React.RefObject<never>} {...(props as object)} />;
}
