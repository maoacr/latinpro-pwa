import { cn } from "cn";

import { shellCyanText, shellDangerText, shellFocus } from "@/components/app-shell/shell-styles";
import { loginLabelText } from "@/components/auth/login-styles";

/*
 * Values of every form field ("Componentes · … · formularios"), defined once for the admin,
 * onboarding and payment forms (ADR-0030, ADR-0031):
 *
 * - field: the height of the buttons (`h-control`), `rounded-inner`, background 50 %, `input` border (contrast 3:1)
 * - label #D6E0F2 600 13 px; "Obligatorio" #7FF3FF / "Opcional" #9FB0CC 500 12 px
 * - read-only field: dashed white 18 % border, white 3 % fill
 * - error #FF8A95 500 13 px
 *
 * `appearance-none`, `block` and `min-w-0` give the native controls (select, date, time) the
 * box of a text input: without them iOS and Safari draw their own size and alignment.
 */

const controlBox =
  "block h-control w-full min-w-0 appearance-none rounded-inner px-4 text-left type-field font-medium";

export const fieldLabel = cn("type-meta font-semibold", loginLabelText);

export const requiredTag = cn("shrink-0 type-tag font-medium whitespace-nowrap", shellCyanText);

export const optionalTag =
  "shrink-0 type-tag font-medium whitespace-nowrap text-muted-foreground";

export const fieldControl = cn(
  controlBox,
  "border border-input bg-background/50 text-foreground placeholder:text-muted-foreground",
  "focus-visible:border-input focus-visible:ring-0 aria-invalid:border-destructive-text aria-invalid:ring-1 aria-invalid:ring-destructive-text",
  shellFocus,
);

/** Longer texts: same box as `fieldControl`, 80 px high. */
export const textAreaControl = cn(fieldControl, "h-20 resize-none py-2.5 leading-normal");

/** A search: the box of a field with its icon; the label is the box, so pressing the icon also writes. */
export const searchBox = cn(
  "flex h-control items-center gap-2 rounded-inner border border-input bg-background/50 px-4",
  "has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring has-focus-visible:outline-solid",
);
export const searchInput =
  "h-full min-w-0 flex-1 border-0 bg-transparent type-field font-medium text-foreground outline-none placeholder:text-muted-foreground";

export const readOnlyControl = cn(
  controlBox,
  "border border-dashed border-primary-foreground/18 bg-primary-foreground/3 text-[color-mix(in_srgb,var(--foreground)_67%,var(--muted-foreground))]",
  shellFocus,
);

export const fieldHint = "m-0 type-meta font-medium text-muted-foreground";

export const fieldError = cn("m-0 type-meta font-medium", shellDangerText);
