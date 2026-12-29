import { cn } from "cn";

import { loginLabelText } from "@/components/auth/login-styles";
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
 * - field: 52 px, 16 px radius, background 50 %, `input` border (ADR-0031 contrast)
 * - label #D6E0F2 600 14 px; "Obligatorio" #7FF3FF / "Opcional" #9FB0CC 500 12 px
 * - field error #FF8A95 500 13 px
 * - note: primary 14 %, accent 30 % border, #7FF3FF 500 14 px, 20 px radius
 * - segmented filter: white 5 % pill track, 36 px items, current primary 35 %
 * - buttons: 56 px pills, primary / white 6 % with white 18 % border
 */

export { shellFocus as adminFocus };

export const pageTitle =
  "m-0 font-display text-[1.75rem] leading-[1.1] font-normal uppercase italic md:text-[2.25rem]";

export const pageSubtitle = cn("m-0 mt-2 text-[0.9375rem] leading-[1.55]", shellSoftText);

export const sectionCard = cn("rounded-[1.75rem] p-6 md:p-8", shellCard);

export const fieldLabel = cn("text-sm leading-[normal] font-semibold", loginLabelText);

export const requiredTag = cn("text-xs leading-[normal] font-medium", shellCyanText);

export const optionalTag = "text-xs leading-[normal] font-medium text-muted-foreground";

export const fieldControl = cn(
  "h-13 w-full rounded-lg border border-input bg-background/50 px-4 text-base font-medium text-foreground placeholder:text-muted-foreground",
  "focus-visible:border-input focus-visible:ring-0 aria-invalid:border-destructive-text aria-invalid:ring-1 aria-invalid:ring-destructive-text",
  shellFocus,
);

export const fieldError = cn("m-0 text-[0.8125rem] leading-[1.4] font-medium", shellDangerText);

export const note = cn(
  "rounded-[1.25rem] border border-accent/30 bg-primary/14 p-4 text-sm leading-[1.5] font-medium",
  shellCyanText,
);

/** Warning note ("Choque: …"): award 14 %, award 40 % border, #F0CF8A. */
export const warningNote =
  "rounded-[1.25rem] border border-award/40 bg-award/14 p-4 text-sm leading-[1.5] font-medium text-[color-mix(in_srgb,var(--award)_60%,var(--primary-foreground))]";

/* Solid primary like the login button: the design's #1A7BFF gradient top gives white
   text under 4.5:1 (WCAG 2.2 AA, ADR-0026). */
export const primaryButton = cn(
  "inline-flex h-14 min-w-40 cursor-pointer items-center justify-center gap-2 rounded-full border-0 bg-primary px-6 text-base leading-[normal] font-semibold text-primary-foreground no-underline inset-shadow-2xs inset-shadow-primary-foreground/30 disabled:cursor-default disabled:opacity-70",
  shellFocus,
);

export const secondaryButton = cn(
  "inline-flex h-14 min-w-40 cursor-pointer items-center justify-center rounded-full border border-primary-foreground/18 bg-primary-foreground/6 px-6 text-base leading-[normal] font-semibold text-foreground no-underline",
  shellFocus,
);

export const iconButton = cn(
  "flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-primary-foreground/18 bg-primary-foreground/6 text-foreground",
  shellFocus,
);

export const segmentTrack = "flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-primary-foreground/5 p-1";

export function segmentItem(current: boolean) {
  return cn(
    "flex h-9 shrink-0 items-center rounded-full px-2.5 text-[0.8125rem] leading-[normal] font-semibold whitespace-nowrap no-underline",
    current ? "bg-primary/35 text-primary-foreground" : shellSoftText,
    shellFocus,
  );
}

export const rowName = "m-0 text-[0.9375rem] leading-[normal] font-semibold";

export const rowMeta = "m-0 text-[0.8125rem] leading-[1.4] font-medium text-muted-foreground";

export const listDivider = "border-b border-primary-foreground/8 last:border-b-0";

/** Load error card ("· error carga"): destructive 14 %, #FF8A95 40 % border. */
export const loadErrorCard =
  "flex flex-col gap-4 rounded-3xl border border-[color-mix(in_srgb,color-mix(in_srgb,var(--destructive-text)_79%,var(--primary-foreground))_40%,transparent)] bg-destructive/14 p-6";

export const loadErrorTitle = cn("m-0 text-base leading-[normal] font-bold", shellDangerText);
