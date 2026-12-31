import { cn } from "cn";

import { rowMeta, rowName } from "@/components/admin/athletes/styles";
import { shellCyanText, shellDangerText, shellFocus } from "@/components/app-shell/shell-styles";

/* Rows of "Deportista | Admin · movil|tablet|escritorio · documentos". */

export { rowMeta, rowName };

/** The actions go below the text on a phone when they do not fit beside it. */
export const documentRow =
  "flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-primary-foreground/8 py-4 first:pt-0 last:border-b-0 last:pb-0";
export const documentText = "flex min-w-0 flex-1 basis-44 flex-col gap-1";
export const documentActions = "ml-auto flex shrink-0 items-center gap-2";

/** 44 px round actions at the end of a row. */
const rowAction = cn(
  "flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-primary-foreground/18 bg-primary-foreground/6 p-0 no-underline",
  shellFocus,
);
export const openAction = cn(rowAction, shellCyanText);
export const replaceAction = cn(rowAction, "text-foreground");
export const deleteAction = cn(rowAction, shellDangerText);

/** "Subir" of a pending document: the main thing to do in the list, as tall as the round actions. */
export const uploadAction = cn(
  "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full border-0 bg-primary px-5 text-sm leading-[normal] font-semibold text-primary-foreground no-underline",
  shellFocus,
);
