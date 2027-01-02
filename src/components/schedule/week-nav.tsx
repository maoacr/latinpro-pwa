import { cn } from "cn";
import Link from "@/components/navigation/app-link";

import { iconButton, rowMeta } from "@/components/admin/athletes/styles";
import { Icon } from "@/components/app-shell/icons";
import { shellCyanText, shellFocus } from "@/components/app-shell/shell-styles";
import { addDays, mondayOf } from "@/lib/attendance/dates";
import { type WeekState, lastMonday, weekHref, weekLabel } from "@/lib/schedule/week";

/*
 * Goes from a week to the next one, as links. No artboard: the round button of the shell on
 * each side of the dates.
 */

export const THIS_WEEK = "Esta semana";
export const BACK_TO_THIS_WEEK = "Volver a esta semana";

function Step({ href, label, isBack = false }: { href: string | null; label: string; isBack?: boolean }) {
  const icon = <Icon name="chevron" className={cn("size-4.5", isBack && "rotate-180")} />;
  // The end of the range keeps the place of the button, so the dates do not move.
  if (href === null) return <span aria-hidden="true" className={cn(iconButton, "cursor-default opacity-40")}>{icon}</span>;
  return (
    <Link href={href} aria-label={label} className={iconButton}>
      {icon}
    </Link>
  );
}

export function WeekNav({ path, ...week }: WeekState & { path: string }) {
  const { monday, today } = week;
  const current = mondayOf(today);
  const to = (target: string) => weekHref(path, { ...week, monday: target });
  return (
    <nav aria-label="Cambiar de semana" className="flex items-center justify-between gap-4 md:justify-start">
      <Step isBack label="Semana anterior" href={monday > current ? to(addDays(monday, -7)) : null} />
      <div className="flex min-w-0 flex-col items-center gap-1 text-center md:w-72">
        <h2 className="m-0 text-base leading-[normal] font-bold">{weekLabel(monday)}</h2>
        {monday === current ? (
          <p className={cn(rowMeta, "leading-6")}>{THIS_WEEK}</p>
        ) : (
          <Link
            href={to(current)}
            className={cn("rounded-lg text-[0.8125rem] leading-6 font-semibold no-underline", shellCyanText, shellFocus)}
          >
            {BACK_TO_THIS_WEEK}
          </Link>
        )}
      </div>
      <Step label="Semana siguiente" href={monday < lastMonday(today) ? to(addDays(monday, 7)) : null} />
    </nav>
  );
}
