import { cn } from "cn";

import { loginLabelText } from "@/components/auth/login-styles";
import {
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
 * - fields: components/forms/styles
 * - note: primary 14 %, accent 30 % border, #7FF3FF 500 14 px, 20 px radius
 * - terms sheet: card 90 %, 28 px top radius (mobile) / 28 px card (tablet, desktop)
 * - buttons: 56 px pills, primary / white 6 % with white 18 % border
 */

export {
  fieldControl,
  fieldError,
  fieldLabel,
  optionalTag,
  readOnlyControl,
  requiredTag,
} from "@/components/forms/styles";

export { note, pageTitle, primaryButton, secondaryButton, sectionCard as card } from "@/components/admin/athletes/styles";

export const onboardingFocus = shellFocus;

export const topBar = cn(
  "flex min-h-control items-center justify-between rounded-full bg-secondary/28 pr-4 pl-2.5 backdrop-blur-[24px]",
  shellGlass,
);

export const topBarLabel = cn("type-body font-semibold", loginLabelText);

export const pageLead = cn("m-0 mt-2 type-body leading-normal", shellSoftText);

export const stepLabel = cn("m-0 type-meta font-semibold", shellCyanText);

/** Named group of fields inside a form. */
export const fieldGroup = "m-0 min-w-0 border-0 p-0";

export const fieldGroupTitle = "mb-3 p-0 type-title font-bold";

export const linkButton = cn(
  "hit-44 cursor-pointer border-0 bg-transparent p-0 type-body font-semibold",
  shellCyanText,
  shellFocus,
);

export const checkboxLabel = "type-body font-semibold text-foreground";

/** Error card ("· error carga"): destructive 14 %, #FF8A95 40 % border. */
export const errorCard =
  "flex flex-col gap-3 rounded-card border border-[color-mix(in_srgb,color-mix(in_srgb,var(--destructive-text)_79%,var(--primary-foreground))_40%,transparent)] bg-destructive/14 p-card outline-none";

export const errorTitle = cn("m-0 type-title font-bold", shellDangerText);

export const sheet = cn(
  "relative z-1 w-full rounded-t-card bg-card/90 px-5 pt-5 pb-6 text-foreground md:w-140 md:rounded-card md:p-page",
  shellGlass,
);
