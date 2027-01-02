import { cn } from "cn";

import {
  shellCard,
  shellCyanText,
  shellDangerText,
  shellFocus,
  shellSoftText,
} from "@/components/app-shell/shell-styles";

/*
 * Visual values of the "Admin · movil|tablet|escritorio · deportistas / deportista
 * crear / deportista credencial" artboards (and their "cargando" / "error carga"
 * states) expressed with the theme tokens (ADR-0030, ADR-0031), reusing the shell and
 * login styles:
 *
 * - section card: white 5 %, blur 22 px, white 12 % border, 28 px radius,
 *   padding 24 px (mobile) / 32 px (tablet, desktop)
 * - fields: components/forms/styles
 * - note: primary 14 %, accent 30 % border, #7FF3FF 500 14 px, 20 px radius
 * - segmented filter: white 5 % pill track, 36 px items, current primary 35 %
 * - buttons: 56 px pills, primary / white 6 % with white 18 % border
 */

export { shellFocus as adminFocus };
export {
  fieldControl,
  fieldError,
  fieldLabel,
  optionalTag,
  readOnlyControl,
  requiredTag,
} from "@/components/forms/styles";

export const pageTitle =
  "m-0 font-display type-page font-normal uppercase italic";

/** Heading inside a card: a form, or "Aún no hay …" in an empty one. */
export const cardHeading = "m-0 font-display type-figure font-normal uppercase italic";

export const pageSubtitle = cn("m-0 mt-2 type-body leading-normal", shellSoftText);

export const sectionCard = cn("rounded-card p-card", shellCard);

export const note = cn(
  "rounded-inner border border-accent/30 bg-primary/14 p-3 type-meta leading-normal font-medium",
  shellCyanText,
);

/** Warning note: award 14 %, award 40 % border, #F0CF8A. */
export const warningNote =
  "rounded-inner border border-award/40 bg-award/14 p-3 type-meta leading-normal font-medium text-[color-mix(in_srgb,var(--award)_60%,var(--primary-foreground))]";

/* Solid primary like the login button: the design's #1A7BFF gradient top gives white
   text under 4.5:1 (WCAG 2.2 AA, ADR-0026). */
export const primaryButton = cn(
  "inline-flex min-h-control min-w-28 cursor-pointer items-center justify-center gap-2 rounded-full border-0 bg-primary px-5 type-body font-semibold text-primary-foreground no-underline inset-shadow-2xs inset-shadow-primary-foreground/30 disabled:cursor-default disabled:opacity-70",
  shellFocus,
);

export const secondaryButton = cn(
  "inline-flex min-h-control min-w-28 cursor-pointer items-center justify-center rounded-full border border-primary-foreground/18 bg-primary-foreground/6 px-5 type-body font-semibold text-foreground no-underline",
  shellFocus,
);

export const iconButton = cn(
  "hit-44 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-primary-foreground/18 bg-primary-foreground/6 text-foreground",
  shellFocus,
);

export const segmentTrack = "flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-primary-foreground/5 p-1";

/** The one just pressed looks as the current one while its data arrives (log L106). */
export const pendingSegment = "has-data-pending:bg-primary/35 has-data-pending:text-primary-foreground";

export function segmentItem(current: boolean) {
  return cn(
    "hit-44 flex h-9 shrink-0 items-center rounded-full px-2.5 type-meta font-semibold whitespace-nowrap no-underline",
    current ? "bg-primary/35 text-primary-foreground" : cn(shellSoftText, pendingSegment),
    shellFocus,
  );
}

/** "Lista / Semana" of "mis clases": the same track as wide as the page, 40 px equal parts. The 14 px
 *  text starts at 640 px, so "Personalizadas" also fits in a third of a 360 px phone. */
export const wideSegmentTrack = "flex gap-1 rounded-full bg-primary-foreground/5 p-1";

export const wideSegmentItem = (current: boolean) =>
  cn(segmentItem(current), "h-10 min-w-0 flex-1 basis-0 justify-center px-0");

export const rowName = "m-0 type-body font-semibold";

export const rowMeta = "m-0 type-meta font-medium text-muted-foreground";

export const listDivider = "border-b border-primary-foreground/8 last:border-b-0";

/** Load error card ("· error carga"): destructive 14 %, #FF8A95 40 % border. */
export const loadErrorCard =
  "flex flex-col gap-stack rounded-card border border-[color-mix(in_srgb,color-mix(in_srgb,var(--destructive-text)_79%,var(--primary-foreground))_40%,transparent)] bg-destructive/14 p-card";

export const loadErrorTitle = cn("m-0 type-title font-bold", shellDangerText);
