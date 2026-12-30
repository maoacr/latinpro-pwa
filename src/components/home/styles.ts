import { cn } from "cn";

import { shellCard, shellFocus, shellSoftText } from "@/components/app-shell/shell-styles";

/*
 * Visual values of "Admin | Entrenador | Deportista · movil|tablet|escritorio · inicio"
 * with the theme tokens (ADR-0030, ADR-0031), on top of the shared admin and payments
 * styles (section card, rows, badges, notes, buttons):
 *
 * - greeting: 600 18 px over #9FB0CC 500 14 px
 * - card label #9FB0CC 500 13 px; card value 700 18 px; card text #B9C6DD 500 14 px
 * - indicator: 24 px radius glass card, 16 px padding, 500 13 px label over a 700 26 px value
 * - buttons: one column on mobile, two equal ones from tablet up
 */

export const greeting = "m-0 text-lg leading-[normal] font-semibold";

export const greetingMeta = "m-0 text-sm leading-[normal] font-medium text-muted-foreground";

export const cardLabel = "m-0 text-[0.8125rem] leading-[normal] font-medium text-muted-foreground";

export const cardValue = "m-0 text-lg leading-[normal] font-bold";

export const cardText = cn("m-0 text-sm leading-[1.5] font-medium", shellSoftText);

export const indicator = cn(
  "flex flex-col gap-2 rounded-3xl p-4 text-foreground no-underline",
  shellCard,
  shellFocus,
);

export const indicatorValue = "text-[1.625rem] leading-[normal] font-bold";

export const awardText = "text-[color-mix(in_srgb,var(--award)_60%,var(--primary-foreground))]";

export const buttonGrid = "mt-4 grid gap-4 md:grid-cols-2";
