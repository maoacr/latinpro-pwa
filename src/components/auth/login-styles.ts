/*
 * Visual values of the Claude Design "Login" pages (móvil, tablet, escritorio)
 * expressed with the theme tokens (ADR-0030, ADR-0031) instead of raw hex:
 *
 * - label and nav text #D6E0F2  -> foreground mixed with muted-foreground (#D8E0EE)
 * - link text #7FF3FF           -> accent mixed with white (#80F2FF)
 * - glass white rgba(255,255,255,a) -> primary-foreground (#FFFFFF) with alpha
 * - focus: 3 px cyan outline with 2 px offset (page style of the design)
 */

export const loginLabelText =
  "text-[color-mix(in_srgb,var(--foreground)_67%,var(--muted-foreground))]";

export const loginLinkText =
  "text-[color-mix(in_srgb,var(--accent)_50%,var(--primary-foreground))]";

export const loginFocus =
  "outline-none focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring";

/** Glass surface shared by the top bar and the form. */
export const loginGlass =
  "border border-primary-foreground/14 inset-shadow-2xs inset-shadow-primary-foreground/16 backdrop-saturate-160";
