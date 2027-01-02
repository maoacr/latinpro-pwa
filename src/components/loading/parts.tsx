import { cn } from "cn";

import { listDivider, sectionCard, segmentTrack, wideSegmentTrack } from "@/components/admin/athletes/styles";
import { dayTrack } from "@/components/schedule/styles";

/*
 * Pieces of the skeletons ("Estados de carga y error": "skeleton con la forma del contenido"). They
 * have the measures of what they stand for, so the page does not jump when the data arrives. Where
 * the real one has its measures in a styles file, they are taken from there: a change reaches both.
 *
 * They are server components on purpose. The skeleton of a screen travels ahead of the tap; with
 * code of its own, the browser would have to fetch that code before drawing it (log L106).
 */

export const LOADING_LABEL = "Cargando";

/** White 16 % and not the 8 % of the artboard: over a card, 8 % is hardly seen on a phone. */
const tone = "bg-primary-foreground/16 motion-safe:animate-pulse";

const range = (count: number) => Array.from({ length: count }, (_, index) => index);

/** What a screen shows while its data arrives, told once to a screen reader. */
export function Loading({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div role="status" aria-label={LOADING_LABEL} className={cn("flex flex-col gap-section", className)}>
      {children}
    </div>
  );
}

/** A line of text, or anything round; the size comes in `className`. */
export function Bar({ className }: { className: string }) {
  return <span aria-hidden="true" className={cn("block max-w-full shrink-0 rounded-full", tone, className)} />;
}

export const Lead = () => <Bar className="my-1 h-3.5 w-72" />;

export function Segments({ items, wide = false }: { items: number; wide?: boolean }) {
  return (
    <div className={cn(wide ? wideSegmentTrack : segmentTrack, "overflow-hidden")}>
      {range(items).map((index) => (
        <span key={index} className={cn("flex h-9 items-center justify-center px-4", wide && "flex-1")}>
          <Bar className="h-3 w-14" />
        </span>
      ))}
    </div>
  );
}

/** A search box or a select, with its label on top when it has one. */
export function FieldBox({ label = false, className }: { label?: boolean; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {label ? <Bar className="h-3 w-24" /> : null}
      <div className="flex h-control items-center rounded-inner border border-input bg-background/50 px-4">
        <Bar className="h-3 w-40" />
      </div>
    </div>
  );
}

export function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn(sectionCard, className)}>{children}</div>;
}

type RowsProps = {
  count?: number;
  /** The photo or the initials of a person. */
  avatar?: boolean;
  /** A badge or a button at the end. */
  end?: boolean;
};

export function Rows({ count = 5, avatar = false, end = false }: RowsProps) {
  return (
    <div>
      {range(count).map((index) => (
        <div
          key={index}
          className={cn("flex items-center gap-3 py-row", listDivider)}
        >
          {avatar ? <Bar className="size-10" /> : null}
          <span className="flex min-w-0 flex-1 flex-col gap-2">
            <Bar className={cn("h-3.5", index % 2 ? "w-2/5" : "w-1/2")} />
            <Bar className="h-2.5 w-3/5" />
          </span>
          {end ? <Bar className="h-7 w-20" /> : null}
        </div>
      ))}
    </div>
  );
}

export const ListCard = (props: RowsProps) => (
  <Card className="py-2">
    <Rows {...props} />
  </Card>
);

/** A card with a title and some lines. */
export function TextCard({ lines = 2 }: { lines?: number }) {
  return (
    <Card className="flex flex-col gap-3">
      <Bar className="h-4 w-44" />
      {range(lines).map((index) => (
        <Bar key={index} className={cn("h-3", index % 2 ? "w-2/5" : "w-3/5")} />
      ))}
    </Card>
  );
}

export function FieldsCard({ fields }: { fields: number }) {
  return (
    <Card className="flex flex-col gap-stack">
      <Bar className="h-4 w-44" />
      {range(fields).map((index) => (
        <FieldBox key={index} label />
      ))}
    </Card>
  );
}

/** Buttons are not drawn as such: they cannot be pressed yet. */
export function Buttons({ count = 1 }: { count?: number }) {
  return (
    <div className="flex flex-col gap-3 md:flex-row">
      {range(count).map((index) => (
        <Bar key={index} className="h-control w-full opacity-50 md:w-48" />
      ))}
    </div>
  );
}

/** The days of a week, with their date. */
export function Days() {
  return (
    <div className={dayTrack}>
      {range(7).map((index) => (
        <span key={index} className="flex h-12 items-center justify-center md:h-9 md:px-3">
          <Bar className="h-3 w-7" />
        </span>
      ))}
    </div>
  );
}

/** The days of a month, five weeks of 44 px. */
export function MonthGrid() {
  return (
    <div className="flex flex-col gap-3">
      <Bar className="h-4 w-36" />
      <div className="grid grid-cols-7 gap-1">
        {range(35).map((index) => (
          <span key={index} className="flex h-11 items-center justify-center">
            <Bar className="size-6" />
          </span>
        ))}
      </div>
    </div>
  );
}
