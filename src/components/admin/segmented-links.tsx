import Link from "next/link";

import { segmentItem, segmentTrack } from "./athletes/styles";

export type SegmentLink = {
  label: string;
  href: string;
  current: boolean;
  /** Full accessible name when the label is an abbreviation ("Lun" → "Lunes"). */
  name?: string;
};

/** Designed segmented filter of the admin lists, as links so it works on the server. */
export function SegmentedLinks({ label, items }: { label: string; items: SegmentLink[] }) {
  return (
    <div role="group" aria-label={label} className={segmentTrack}>
      {items.map((item) => (
        <Link
          key={item.label}
          href={item.href}
          aria-label={item.name}
          aria-current={item.current ? "true" : undefined}
          className={segmentItem(item.current)}
        >
          {item.label}
        </Link>
      ))}
    </div>
  );
}
