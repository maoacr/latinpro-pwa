import { cn } from "cn";

import { shellCard, shellFocus, shellSoftText } from "@/components/app-shell/shell-styles";

/*
 * Visual values of "Primer ingreso · movil|tablet|escritorio · elegir plan" and
 * "Deportista · movil|tablet|escritorio · mi plan [cambio programado]" with the theme
 * tokens (ADR-0030, ADR-0031), on top of the onboarding styles (card, title, lead,
 * buttons, note):
 *
 * - package row: 16 × 24 px padding, 20 px radius, white 12 % border, white 4 % fill;
 *   chosen: accent border, accent 10 % fill; 24 px indicator (white 35 % ring, or the
 *   primary dot with the check)
 * - title 600 16 px; meta #9FB0CC 500 13 px
 * - toggle and stepper rows: the glass card surface with 20 px radius
 * - switch 52 × 30, white 18 % track (primary when on), 24 px white thumb
 * - stepper buttons 40 px, white 20 % ring; value 700 18 px
 * - total row: primary 14 %, accent 30 % border; label 600 15 px, amount 700 18 px
 * - "Mi plan" rows: label #9FB0CC 500 13 px over 600 15 px value, white 8 % separators
 * - "Aplica desde…" badge: award 14 % fill, award 40 % border, #F0CF8A 600 12 px
 * - confirmation card: the secondary glass of the bars, 24 px radius, 700 18 px title
 */

export const optionRow = cn(
  "flex cursor-pointer items-center justify-between gap-3 rounded-inner border px-4 py-3",
  "has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring has-[:focus-visible]:outline-solid",
);

/** A package row that is a button instead of the label of a radio. */
export const optionButton = cn("w-full bg-transparent text-left text-foreground", shellFocus);

export const optionIdle = "border-primary-foreground/12 bg-primary-foreground/4";

export const optionChosen = "border-accent bg-accent/10";

export const optionTitle = "m-0 type-body font-semibold";

export const optionMeta = "m-0 type-meta font-medium text-muted-foreground";

export const indicatorIdle = "size-6 shrink-0 rounded-full border border-primary-foreground/35";

export const indicatorChosen =
  "flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground";

export const glassRow = cn(
  "flex items-center justify-between gap-3 rounded-inner px-4 py-3",
  shellCard,
);

export const rowLabel = "m-0 type-body font-semibold";

export const switchTrack = cn(
  "hit-44 inline-block h-7.5 w-13 shrink-0 cursor-pointer rounded-full border-0 bg-primary-foreground/18 p-0 aria-checked:bg-primary",
  shellFocus,
);

export const switchThumb =
  "absolute top-0.75 left-1 size-6 rounded-full bg-primary-foreground transition-transform motion-reduce:transition-none";

export const stepButton = cn(
  "hit-44 flex size-10 cursor-pointer items-center justify-center rounded-full border border-primary-foreground/20 bg-transparent p-0 text-foreground disabled:cursor-default disabled:opacity-40",
  shellFocus,
);

export const stepValue = "min-w-6 text-center type-title font-bold";

export const totalRow =
  "flex items-center justify-between gap-3 rounded-inner border border-accent/30 bg-primary/14 px-4 py-3";

export const totalAmount = "m-0 type-title font-bold";

export const planLabel = "type-meta font-medium text-muted-foreground";

export const planValue = "m-0 type-body font-semibold";

export const planDetail = cn("m-0 type-meta leading-normal font-medium", shellSoftText);

export const planRow = "flex flex-col gap-2 border-b border-primary-foreground/8 py-row";

export const awardBadge =
  "inline-flex h-7 items-center rounded-full border border-award/40 bg-award/14 px-3 type-tag font-semibold whitespace-nowrap text-[color-mix(in_srgb,var(--award)_60%,var(--primary-foreground))]";

export const confirmCard = cn(
  "flex flex-col gap-stack rounded-card border border-primary-foreground/14 bg-secondary/28 p-card inset-shadow-2xs inset-shadow-primary-foreground/16 backdrop-blur-[24px] backdrop-saturate-160",
);

export const confirmTitle = "m-0 type-title font-bold";

export const confirmText = "m-0 type-meta leading-normal font-medium text-foreground";

export const buttonRow = "flex flex-col gap-3 md:flex-row";
