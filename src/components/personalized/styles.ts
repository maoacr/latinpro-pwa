import { cn } from "cn";

import { shellFocus, shellSoftText } from "@/components/app-shell/shell-styles";
import type { StateTone } from "@/lib/personalized/classes";
import { badgeTones } from "@/components/payments/styles";

/*
 * Visual values of the personalized classes on top of the shared admin, payments and home
 * styles ("Deportista · … · creditos | detalle", "Admin · … · agendar | calendario", ADR-0030):
 *
 * - day: 44 px, 14 px radius; with hours free it has the border of a field, without them muted text
 * - option (an hour, a coach): glass row of 20 px radius; the chosen one primary 35 %, accent border
 */

export const stateBadge = (tone: StateTone) => badgeTones[tone];

/** 44 px: what a finger needs, also with seven in a phone of 320 px. */
export const dayButton = cn(
  "relative flex h-11 w-full cursor-pointer items-center justify-center rounded-[0.875rem] border border-input bg-primary-foreground/6 p-0 text-[0.9375rem] leading-[normal] font-semibold text-foreground",
  "aria-disabled:cursor-default aria-disabled:border-transparent aria-disabled:bg-transparent aria-disabled:font-medium aria-disabled:text-muted-foreground",
  "aria-pressed:border-accent aria-pressed:bg-primary/35 aria-pressed:text-primary-foreground",
  shellFocus,
);

/** Under the number of today. */
export const todayMark = "absolute bottom-1.5 h-0.5 w-4 rounded-full bg-current";

export const optionList = "m-0 flex list-none flex-col gap-2 p-0";

/** An hour or a coach to choose, as wide as its card. */
export const optionRow = cn(
  "flex cursor-pointer items-start gap-3 rounded-[1.25rem] border border-primary-foreground/18 bg-primary-foreground/6 px-4 py-3",
  "has-[:checked]:border-accent has-[:checked]:bg-primary/35 has-[:disabled]:cursor-default has-[:disabled]:border-dashed has-[:disabled]:bg-transparent",
  "has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring has-[:focus-visible]:outline-solid",
);

/** The circle of an option: filled when it is the chosen one, so it does not depend on the color. */
export const optionMark =
  "flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-muted-foreground after:size-2.5 after:scale-0 after:rounded-full after:bg-accent peer-checked:border-accent peer-checked:after:scale-100 peer-disabled:opacity-40";

export const rowLink = cn("flex items-center justify-between gap-4 rounded-lg py-4 text-foreground no-underline", shellFocus);

export const bodyText = cn("m-0 text-sm leading-[1.5] font-medium", shellSoftText);
