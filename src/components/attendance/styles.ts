import { cn } from "cn";

import { primaryButton } from "@/components/admin/athletes/styles";
import { shellCyanText, shellFocus } from "@/components/app-shell/shell-styles";

/*
 * Visual values of "Entrenador · … · asistencia" and "Admin · … · asistencia" with the
 * theme tokens (ADR-0030, ADR-0031). The rest comes from the shared styles: section card,
 * rows, segmented filter, badges (accent, award, danger) and the award note.
 *
 * - "Asiste / No asiste": white 5 % pill track, 36 px items, pressed primary 35 %, white
 * - conflict and error cards: destructive 14 %, #FF8A95 40 % border
 * - progress: 8 px pill, white 12 % track, primary → accent fill
 */

export const textButton = cn(
  "hit-44 min-h-6 cursor-pointer rounded-inner border-0 bg-transparent p-0 type-body font-semibold no-underline",
  shellCyanText,
  shellFocus,
);

export const wideButton = cn(primaryButton, "w-full");

export const choiceTrack = "flex shrink-0 gap-1 rounded-full bg-primary-foreground/5 p-1";

export const choiceItem = cn(
  "hit-44 h-9 cursor-pointer rounded-full border-0 bg-transparent px-2.5 type-meta font-semibold text-[color-mix(in_srgb,var(--foreground)_31%,var(--muted-foreground))]",
  "aria-checked:bg-primary/35 aria-checked:text-primary-foreground aria-pressed:bg-primary/35 aria-pressed:text-primary-foreground",
  shellFocus,
);

export const pendingText =
  "m-0 type-meta font-semibold text-[color-mix(in_srgb,var(--award)_60%,var(--primary-foreground))]";

export const cardTitle = "m-0 type-body font-semibold";
