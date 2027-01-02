"use client";

import { cn } from "cn";
import { useEffect, useId, useRef, useState } from "react";

import { iconButton } from "@/components/admin/athletes/styles";
import { Icon } from "@/components/app-shell/icons";
import { longDay } from "@/lib/attendance/dates";
import { type BookingCalendar, dayForKey, freeHours, freeLabel, monthWeeks, monthsOf, openHours, sameDayIn } from "@/lib/personalized/calendar";
import { monthName } from "@/lib/plans/plan-choice";

import { dayButton, todayMark } from "./styles";

/*
 * "Admin · movil|tablet|escritorio · calendario", to choose a day: the grid of the ARIA Authoring
 * Practices. One day is in the tab order; the arrows, Home, End, Page Up and Page Down go around the
 * others. The days without hours can be reached too, so they can be read, but not chosen.
 */

const WEEKDAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

/** "Enero de 2027" */
function monthTitle(month: string): string {
  const name = monthName(month);
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} de ${month.slice(0, 4)}`;
}

/** "Viernes 8 de enero, 6 horas libres" */
const dayName = (date: string, free: number, isToday: boolean) => `${longDay(date)}${isToday ? ", hoy" : ""}, ${freeLabel(free)}`;

export function BookingMonth({
  calendar,
  today,
  isAdmin,
  value,
  onChange,
}: {
  calendar: BookingCalendar;
  today: string;
  /** An admin can also choose an hour that is full. */
  isAdmin: boolean;
  /** "YYYY-MM-DD" */
  value: string;
  onChange: (date: string) => void;
}) {
  const id = useId();
  const grid = useRef<HTMLTableElement>(null);
  const [active, setActive] = useState(value);
  /** Only a key moves the focus: not a tap on the buttons of the month. */
  const focusNext = useRef(false);
  const months = monthsOf(calendar);
  // The calendar may come back without the month that was open.
  const shown = months.includes(active.slice(0, 7)) ? active : value;
  const month = shown.slice(0, 7);
  const days = new Map(calendar.days.map((day) => [day.date, day]));

  useEffect(() => {
    if (!focusNext.current) return;
    focusNext.current = false;
    grid.current?.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus();
  }, [shown]);

  function handleKeyDown(event: React.KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const next = dayForKey(event.key, shown, months);
    if (!next) return;
    event.preventDefault();
    focusNext.current = next !== shown;
    setActive(next);
  }

  const step = (by: number, label: string) => {
    const target = months[months.indexOf(month) + by];
    return (
      <button
        type="button"
        aria-label={label}
        // It keeps its place and the focus when there is nowhere else to go.
        aria-disabled={!target}
        className={cn(iconButton, "size-11 aria-disabled:cursor-default aria-disabled:opacity-40")}
        onClick={() => target && setActive(sameDayIn(target, shown))}
      >
        <Icon name="chevron" className={cn("size-4.5", by < 0 && "rotate-180")} />
      </button>
    );
  };

  return (
    <div className="flex w-full max-w-md flex-col gap-3">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 id={`${id}-month`} aria-live="polite" className="m-0 type-title font-bold">
          {monthTitle(month)}
        </h2>
        {months.length > 1 ? (
          <div className="flex gap-2">
            {step(-1, "Mes anterior")}
            {step(1, "Mes siguiente")}
          </div>
        ) : null}
      </div>
      <table
        ref={grid}
        role="grid"
        aria-labelledby={`${id}-month`}
        className="-mx-1 w-[calc(100%+0.5rem)] table-fixed border-separate border-spacing-x-0.5 border-spacing-y-1"
        onKeyDown={handleKeyDown}
      >
        <thead>
          <tr>
            {WEEKDAYS.map((name) => (
              <th key={name} scope="col" abbr={name} className="p-0 pb-1 type-tag font-semibold text-muted-foreground">
                {name.slice(0, 2)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthWeeks(month).map((week) => (
            <tr key={week.find((date) => date !== null)}>
              {week.map((date, index) => {
                if (!date) return <td key={index} className="p-0" />;
                const day = days.get(date);
                const canChoose = openHours(day, isAdmin) > 0;
                return (
                  <td key={date} className="p-0">
                    <button
                      type="button"
                      tabIndex={date === shown ? 0 : -1}
                      aria-label={dayName(date, freeHours(day), date === today)}
                      aria-pressed={date === value}
                      aria-current={date === today ? "date" : undefined}
                      aria-disabled={!canChoose}
                      className={dayButton}
                      onClick={() => {
                        setActive(date);
                        if (canChoose) onChange(date);
                      }}
                    >
                      {Number(date.slice(8))}
                      {date === today ? <span aria-hidden="true" className={todayMark} /> : null}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
