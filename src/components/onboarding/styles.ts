import { cn } from "cn";

import { loginLabelText } from "@/components/auth/login-styles";
import {
  shellCard,
  shellCyanText,
  shellDangerText,
  shellFocus,
  shellGlass,
  shellSoftText,
} from "@/components/app-shell/shell-styles";

/*
 * Visual values of the "Primer ingreso · movil|tablet|escritorio · terminos … / datos …"
 * artboards expressed with the theme tokens (ADR-0030, ADR-0031), reusing the shell and
 * login styles (same values as the admin forms):
 *
 * - top bar: 56/64 px glass pill, secondary 28 %, logo icon + "Primer ingreso"
 * - card: white 5 %, blur 22 px, white 12 % border, 28 px radius, 24/32 px padding
 * - step label #7FF3FF 600 13 px; progress: 6 segments, 4 px, accent / white 12 %
 * - field: 52 px, 16 px radius, background 50 %, `input` border (ADR-0031 contrast);
 *   club-loaded fields: dashed white 18 % border, white 3 % fill
 * - "Obligatorio" #7FF3FF / "Opcional" and "Cargado por el club" #9FB0CC 500 12 px
 * - note: primary 14 %, accent 30 % border, #7FF3FF 500 14 px, 20 px radius
 * - terms sheet: card 90 %, 28 px top radius (mobile) / 28 px card (tablet, desktop)
 * - buttons: 56 px pills, primary / white 6 % with white 18 % border
 */

export const onboardingFocus = shellFocus;

export const topBar = cn(
  "flex h-14 items-center justify-between rounded-full bg-secondary/28 pr-4 pl-2.5 backdrop-blur-[24px] md:h-16 md:pr-5",
  shellGlass,
);

export const topBarLabel = cn("text-[0.9375rem] leading-[normal] font-semibold", loginLabelText);

export const pageTitle =
  "m-0 font-display text-[1.75rem] leading-[1.1] font-normal uppercase italic md:text-[2rem]";

export const pageLead = cn("m-0 mt-2 text-[0.9375rem] leading-[1.55]", shellSoftText);

export const card = cn("rounded-[1.75rem] p-6 md:p-8", shellCard);

export const stepLabel = cn("m-0 text-[0.8125rem] leading-[normal] font-semibold", shellCyanText);

export const fieldLabel = cn("text-sm leading-[normal] font-semibold", loginLabelText);

export const requiredTag = cn("text-xs leading-[normal] font-medium", shellCyanText);

export const optionalTag = "text-xs leading-[normal] font-medium text-muted-foreground";

export const fieldControl = cn(
  "h-13 w-full rounded-lg border border-input bg-background/50 px-4 text-base font-medium text-foreground placeholder:text-muted-foreground",
  "focus-visible:border-input focus-visible:ring-0 aria-invalid:border-destructive-text aria-invalid:ring-1 aria-invalid:ring-destructive-text",
  shellFocus,
);

export const readOnlyControl = cn(
  "h-13 w-full rounded-lg border border-dashed border-primary-foreground/18 bg-primary-foreground/3 px-4 text-base font-medium text-[color-mix(in_srgb,var(--foreground)_67%,var(--muted-foreground))]",
  shellFocus,
);

export const fieldError = cn("m-0 text-[0.8125rem] leading-[1.4] font-medium", shellDangerText);

export const note = cn(
  "m-0 rounded-[1.25rem] border border-accent/30 bg-primary/14 p-4 text-sm leading-[1.5] font-medium",
  shellCyanText,
);

/* Solid primary like the login button (WCAG 2.2 AA, ADR-0026). */
export const primaryButton = cn(
  "inline-flex h-14 min-w-40 cursor-pointer items-center justify-center gap-2 rounded-full border-0 bg-primary px-6 text-base leading-[normal] font-semibold text-primary-foreground no-underline inset-shadow-2xs inset-shadow-primary-foreground/30 disabled:cursor-default disabled:opacity-70",
  shellFocus,
);

export const secondaryButton = cn(
  "inline-flex h-14 min-w-40 cursor-pointer items-center justify-center rounded-full border border-primary-foreground/18 bg-primary-foreground/6 px-6 text-base leading-[normal] font-semibold text-foreground no-underline",
  shellFocus,
);

export const linkButton = cn(
  "cursor-pointer border-0 bg-transparent p-0 text-[0.9375rem] leading-[normal] font-semibold",
  shellCyanText,
  shellFocus,
);

export const checkboxLabel = "text-[0.9375rem] leading-[1.45] font-semibold text-foreground";

/** Error card ("· error carga"): destructive 14 %, #FF8A95 40 % border. */
export const errorCard =
  "flex flex-col gap-3 rounded-3xl border border-[color-mix(in_srgb,color-mix(in_srgb,var(--destructive-text)_79%,var(--primary-foreground))_40%,transparent)] bg-destructive/14 p-5 outline-none";

export const errorTitle = cn("m-0 text-base leading-[normal] font-bold", shellDangerText);

export const sheet = cn(
  "relative z-1 w-full rounded-t-[1.75rem] bg-card/90 px-5 pt-7 pb-8 text-foreground md:w-140 md:rounded-[1.75rem] md:p-8",
  shellGlass,
);
