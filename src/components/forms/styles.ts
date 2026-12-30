import { cn } from "cn";

import { shellCyanText, shellDangerText, shellFocus } from "@/components/app-shell/shell-styles";
import { loginLabelText } from "@/components/auth/login-styles";

/*
 * Values of every form field ("Componentes · … · formularios"), defined once for the admin,
 * onboarding and payment forms (ADR-0030, ADR-0031):
 *
 * - field: 52 px, 16 px radius, background 50 %, `input` border (contrast 3:1)
 * - label #D6E0F2 600 14 px; "Obligatorio" #7FF3FF / "Opcional" #9FB0CC 500 12 px
 * - read-only field: dashed white 18 % border, white 3 % fill
 * - error #FF8A95 500 13 px
 *
 * `appearance-none`, `block` and `min-w-0` give the native controls (select, date, time) the
 * box of a text input: without them iOS and Safari draw their own size and alignment.
 */

const controlBox =
  "block h-13 w-full min-w-0 appearance-none rounded-lg px-4 text-left text-base font-medium";

export const fieldLabel = cn("text-sm leading-[1.25] font-semibold", loginLabelText);

export const requiredTag = cn("shrink-0 text-xs leading-[1.45] font-medium whitespace-nowrap", shellCyanText);

export const optionalTag =
  "shrink-0 text-xs leading-[1.45] font-medium whitespace-nowrap text-muted-foreground";

export const fieldControl = cn(
  controlBox,
  "border border-input bg-background/50 text-foreground placeholder:text-muted-foreground",
  "focus-visible:border-input focus-visible:ring-0 aria-invalid:border-destructive-text aria-invalid:ring-1 aria-invalid:ring-destructive-text",
  shellFocus,
);

/** Longer texts: same box as `fieldControl`, 96 px high. */
export const textAreaControl = cn(fieldControl, "h-24 resize-none py-3 leading-[1.5]");

export const readOnlyControl = cn(
  controlBox,
  "border border-dashed border-primary-foreground/18 bg-primary-foreground/3 text-[color-mix(in_srgb,var(--foreground)_67%,var(--muted-foreground))]",
  shellFocus,
);

export const fieldHint = "m-0 text-[0.8125rem] leading-[1.4] font-medium text-muted-foreground";

export const fieldError = cn("m-0 text-[0.8125rem] leading-[1.4] font-medium", shellDangerText);
