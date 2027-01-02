/*
 * Visual values of the Estructura / Menú / Cerrar sesión / Sistema artboards expressed
 * with the theme tokens (ADR-0030, ADR-0031) instead of raw hex:
 *
 * - body text #B9C6DD     -> foreground 31 % + muted-foreground
 * - "Pronto" text #6B7C9C -> muted-foreground 61 % + muted
 * - danger text #FF8A95   -> destructive-text 79 % + primary-foreground
 * - avatar cyan #7FF3FF   -> accent 50 % + primary-foreground (same as the login link)
 * - list icon #C3D0E6   -> foreground 45 % + muted-foreground (≈ #C5D0E3)
 * - glass white rgba(255,255,255,a) -> primary-foreground with alpha
 */

export const shellSoftText =
  "text-[color-mix(in_srgb,var(--foreground)_31%,var(--muted-foreground))]";

/** Row icons of the "Más" list ("Estructura movil mas"). */
export const shellListIcon =
  "text-[color-mix(in_srgb,var(--foreground)_45%,var(--muted-foreground))]";

export const shellSoonText =
  "text-[color-mix(in_srgb,var(--muted-foreground)_61%,var(--muted))]";

export const shellDangerText =
  "text-[color-mix(in_srgb,var(--destructive-text)_79%,var(--primary-foreground))]";

/** Round avatar with the user icon (header button, menus, sidebar). Literal classes
 *  so Tailwind can see them: border = #7FF3FF at 40 %, icon = #7FF3FF. */
export const shellAvatar =
  "flex shrink-0 items-center justify-center rounded-full border bg-primary/25 border-[color-mix(in_srgb,color-mix(in_srgb,var(--accent)_50%,var(--primary-foreground))_40%,transparent)] text-[color-mix(in_srgb,var(--accent)_50%,var(--primary-foreground))]";

/**
 * Avatar of the header "Menú de usuario" button. "default": the cyan avatar of the
 * Estructura artboards. "board" (every role, "Admin | Entrenador | Deportista · movil|
 * tablet|escritorio · *"): the 40 px neutral glass circle (border white 18 %, fill
 * white 6 %, foreground icon of 18 px) at every size.
 */
export const shellTriggerAvatar = {
  default: `${shellAvatar} size-10 md:size-11`,
  board:
    "hit-44 flex size-10 shrink-0 items-center justify-center rounded-full border border-primary-foreground/18 bg-primary-foreground/6 text-foreground",
} as const;

export const shellTriggerIcon = {
  default: "size-5 md:size-5.5",
  board: "size-4.5",
} as const;

export const shellCyanText =
  "text-[color-mix(in_srgb,var(--accent)_50%,var(--primary-foreground))]";

/** Frosted surface of the bars, sheets and dialogs. */
export const shellGlass =
  "border border-primary-foreground/14 inset-shadow-2xs inset-shadow-primary-foreground/16 backdrop-blur-[24px] backdrop-saturate-160";

/** Lighter card surface (cards of the content area). */
export const shellCard =
  "border border-primary-foreground/12 bg-primary-foreground/5 inset-shadow-2xs inset-shadow-primary-foreground/14 backdrop-blur-[22px]";

export const shellFocus =
  "outline-none focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring";

/** Page background shared with the login (radial secondary -> background). */
export const shellBackground =
  "bg-[radial-gradient(ellipse_at_80%_4%,var(--secondary)_0%,var(--background)_55%)]";
