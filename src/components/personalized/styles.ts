import { cn } from "cn";

import { shellFocus, shellSoftText } from "@/components/app-shell/shell-styles";
import type { StateTone } from "@/lib/personalized/classes";
import { badgeTones } from "@/components/payments/styles";

/*
 * Visual values of the personalized classes on top of the shared admin, payments and home
 * styles ("Deportista · … · creditos | detalle", "Admin · … · agendar", ADR-0030). The hours
 * are the day buttons of "grupo nuevo": 48 px pills, the chosen one primary 35 %.
 */

export const stateBadge = (tone: StateTone) => badgeTones[tone];

export const hourGrid = "m-0 grid list-none grid-cols-3 gap-3 p-0 @md:grid-cols-5";

export const hourOption = cn(
  "flex h-12 cursor-pointer items-center justify-center rounded-full border border-primary-foreground/18 bg-primary-foreground/6 text-[0.9375rem] leading-[normal] font-semibold",
  "has-[:checked]:border-accent has-[:checked]:bg-primary/35 has-[:checked]:text-primary-foreground",
  "has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring has-[:focus-visible]:outline-solid",
);

export const rowLink = cn("flex items-center justify-between gap-4 rounded-lg py-4 text-foreground no-underline", shellFocus);

export const bodyText = cn("m-0 text-sm leading-[1.5] font-medium", shellSoftText);
