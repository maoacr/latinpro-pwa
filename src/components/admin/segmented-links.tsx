import Link from "@/components/navigation/app-link";

import { segmentItem, segmentTrack, wideSegmentItem, wideSegmentTrack } from "./athletes/styles";
import { SegmentTrack } from "./segment-track";

export type SegmentLink = {
  label: string;
  href: string;
  current: boolean;
  /** Full accessible name when the label is an abbreviation ("Lun" → "Lunes"). */
  name?: string;
};

/** Designed segmented filter of the admin lists, as links so it works on the server. */
export function SegmentedLinks({
  label,
  items,
  wide = false,
}: {
  label: string;
  items: SegmentLink[];
  /** As wide as the page with equal parts ("Lista / Semana" of "mis clases"). */
  wide?: boolean;
}) {
  return (
    <SegmentTrack
      role="group"
      aria-label={label}
      current={items.find((item) => item.current)?.href}
      className={wide ? wideSegmentTrack : segmentTrack}
    >
      {items.map((item) => (
        <Link
          key={item.label}
          href={item.href}
          aria-label={item.name}
          aria-current={item.current ? "true" : undefined}
          className={(wide ? wideSegmentItem : segmentItem)(item.current)}
        >
          {item.label}
        </Link>
      ))}
    </SegmentTrack>
  );
}
