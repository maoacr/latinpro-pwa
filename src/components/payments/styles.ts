import { cn } from "cn";

import { shellCard, shellCyanText, shellDangerText, shellFocus, shellSoftText } from "@/components/app-shell/shell-styles";

import type { BadgeTone } from "@/lib/payments/athlete";

/*
 * Visual values of "Deportista · movil · pagos [bre-b | subir comprobante | historial |
 * rechazado | detalle | vacio]" with the theme tokens (ADR-0030, ADR-0031):
 *
 * - list card: the glass card, 28 px radius; rows 600 16 px title over a 500 14 px amount,
 *   white 8 % separators
 * - badges 28 px pills, 600 12 px: Pagado cyan (accent), Por confirmar award, Pendiente
 *   neutral white, Rechazado and Vencido danger
 * - timeline: 12 px dots (accent done, white 30 % next) joined by a white 20 % line
 * - copy buttons: 40 px round, white 20 % ring
 * - steps: 32 px primary 30 % number circles
 * - dropzone: accent 40 % dashed border, primary 14 % fill, 20 px radius
 * - reason box: award 14 % fill, award 40 % border, award text
 * - history filter: white 6 % track, the active one primary 40 %
 */

export const listCard = cn("flex flex-col rounded-card px-card py-1", shellCard);

export const listRow =
  "flex items-center justify-between gap-3 border-b border-primary-foreground/8 py-row text-foreground no-underline last:border-b-0";

export const rowTitle = "m-0 type-body font-semibold";

export const rowMeta = cn("m-0 mt-1 type-meta font-medium", shellSoftText);

const badgeBase =
  "inline-flex h-7 shrink-0 items-center rounded-full border px-3 type-tag font-semibold whitespace-nowrap";

export const badgeTones: Record<BadgeTone | "rejected", string> = {
  neutral: cn(badgeBase, "border-primary-foreground/20 bg-primary-foreground/8 text-foreground"),
  award: cn(
    badgeBase,
    "border-award/40 bg-award/14 text-[color-mix(in_srgb,var(--award)_60%,var(--primary-foreground))]",
  ),
  info: cn(badgeBase, "border-accent/40 bg-accent/14", shellCyanText),
  danger: cn(
    badgeBase,
    "border-[color-mix(in_srgb,var(--destructive-text)_79%,var(--primary-foreground))]/40 bg-destructive/14",
    shellDangerText,
  ),
  rejected: cn(
    badgeBase,
    "border-[color-mix(in_srgb,var(--destructive-text)_79%,var(--primary-foreground))]/40 bg-destructive/14",
    shellDangerText,
  ),
};

export const sectionCard = cn("flex flex-col gap-stack rounded-card p-card", shellCard);

export const sectionTitle = "m-0 type-body font-semibold";

export const amountLarge = "m-0 type-title font-bold";

export const timeline = "m-0 flex list-none flex-col p-0";

export const timelineItem =
  "relative flex gap-3 pb-5 last:pb-0 before:absolute before:top-4 before:bottom-0 before:left-1.25 before:w-px before:bg-primary-foreground/20 last:before:hidden";

export const timelineDotDone = "relative mt-1 size-3 shrink-0 rounded-full bg-accent";

export const timelineDotNext = "relative mt-1 size-3 shrink-0 rounded-full bg-primary-foreground/30";

export const copyButton = cn(
  "hit-44 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-primary-foreground/20 bg-primary-foreground/6 p-0 text-foreground",
  shellFocus,
);

export const keyRow = "flex items-center justify-between gap-3 border-b border-primary-foreground/8 py-row last:border-b-0";

export const keyLabel = "m-0 type-meta font-medium text-muted-foreground";

export const keyValue = "m-0 mt-1 type-body font-semibold break-all";

export const stepNumber =
  "flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/30 type-meta font-bold";

export const stepIcon = cn("hit-44 flex size-10 shrink-0 items-center justify-center rounded-full", shellCyanText);

export const dropzone = cn(
  "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-inner border border-dashed border-accent/40 bg-primary/14 px-card py-6 text-center",
  "has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring has-[:focus-visible]:outline-solid",
);

export const fileChip = cn("flex items-center gap-3 rounded-inner px-5 py-3", shellCard);

export const reasonBox =
  "m-0 rounded-inner border border-award/40 bg-award/14 p-3 type-meta leading-normal font-medium text-[color-mix(in_srgb,var(--award)_60%,var(--primary-foreground))]";

export const filterTrack = "flex gap-1 rounded-full border border-primary-foreground/10 bg-primary-foreground/6 p-1";

export const filterButton = cn(
  "hit-44 h-10 min-w-0 flex-1 cursor-pointer rounded-full border-0 bg-transparent px-2 type-meta font-semibold text-muted-foreground aria-pressed:bg-primary/40 aria-pressed:text-foreground",
  shellFocus,
);

export const emptyCard = cn("flex flex-col items-center gap-3 rounded-card px-card py-6 text-center", shellCard);

export const emptyTitle = "m-0 font-display type-figure uppercase italic";
