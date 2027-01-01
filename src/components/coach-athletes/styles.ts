import { cn } from "cn";

import { primaryButton } from "@/components/admin/athletes/styles";
import { shellCyanText, shellFocus } from "@/components/app-shell/shell-styles";

/* "Entrenador · movil|tablet|escritorio · deportistas / deportista perfil". */

/** Round 44 px call button of a row, with the cyan of the actions. */
export const callButton = cn(
  "flex size-11 shrink-0 items-center justify-center rounded-full border border-accent/40 bg-accent/14 no-underline",
  shellCyanText,
  shellFocus,
);

/** The call of the profile: the first thing to press in an accident. */
export const callAction = cn(primaryButton, "w-full md:w-fit");

export const cardTitle = "m-0 text-[0.9375rem] leading-[normal] font-semibold";

/** Title of a card and, at its right, what can be done with it. */
export const cardHeader = "flex items-center justify-between gap-4";

/** What she reported, in full, over the muted text of what she did not. */
export const reportedText = "m-0 text-[0.9375rem] leading-[1.5] font-medium break-words whitespace-pre-line";
