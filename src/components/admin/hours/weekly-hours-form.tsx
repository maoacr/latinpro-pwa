"use client";

import { cn } from "cn";
import { PlusIcon, XIcon } from "lucide-react";
import { useId, useState } from "react";

import { BusyButton, DateControl, ErrorSummary, FormActions, ServerAlert } from "@/components/admin/athletes/form-parts";
import { fieldError, iconButton, listDivider, rowMeta, sectionCard } from "@/components/admin/athletes/styles";
import { textButton } from "@/components/attendance/styles";
import { type Slot, WEEKDAYS, type Weekday, compareSlots, weekdayName } from "@/lib/groups/week";
import {
  type ConfirmableAction,
  HOURS_MESSAGES,
  type HourErrors,
  type HourValues,
  hourErrorKey,
  parseWeek,
  weekErrors,
} from "@/lib/hours/hours";

import { useConfirmedChange } from "./confirmed-change";

/*
 * A usual week, of the academy or of a coach (ADR-0038): several ranges per day, and a day
 * without any is closed. No artboard: the fields and rows of the group form.
 */

const TIMES = [
  { key: "startsAt", label: "Desde" },
  { key: "endsAt", label: "Hasta" },
] as const;

/** The hours of a day in every other day of the week. */
export function copyToWeek(hours: readonly HourValues[], weekday: Weekday): HourValues[] {
  const day = hours.filter((hour) => hour.weekday === weekday);
  return WEEKDAYS.flatMap(({ value }) => day.map((hour) => ({ ...hour, weekday: value })));
}

/** A range after the last one of the day: the afternoon, once there is a morning. */
const newRange = (weekday: Weekday, isFirst: boolean): HourValues =>
  isFirst ? { weekday, startsAt: "08:00", endsAt: "12:00" } : { weekday, startsAt: "14:00", endsAt: "20:00" };

export function WeeklyHoursForm({
  hours: saved,
  title,
  intro,
  closedLabel,
  allowEmpty,
  action,
}: {
  hours: readonly Slot[];
  title: string;
  intro: string;
  /** What a day without hours says. */
  closedLabel: string;
  /** A coach can have no hours; the academy cannot. */
  allowEmpty: boolean;
  action: ConfirmableAction<HourValues[]>;
}) {
  const [hours, setHours] = useState<HourValues[]>(() => [...saved]);
  const [errors, setErrors] = useState<HourErrors>({});
  const [empty, setEmpty] = useState(false);
  const [version, setVersion] = useState(0);
  const change = useConfirmedChange({ action, success: "Horario guardado" });
  const baseId = useId();
  const idOf = (index: number, time: "startsAt" | "endsAt") => `${baseId}-${index}-${time}`;

  function update(next: HourValues[]) {
    setHours(next);
    // Errors are keyed by position, and the positions may have moved.
    setErrors({});
    setEmpty(false);
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = parseWeek(hours);
    if (!parsed.success) {
      setErrors(weekErrors(parsed.error));
      setVersion((current) => current + 1);
      return;
    }
    if (parsed.data.length === 0 && !allowEmpty) return setEmpty(true);
    change.submit(parsed.data);
  }

  const summary = hours.flatMap((hour, index) =>
    TIMES.flatMap(({ key, label }) => {
      const message = errors[hourErrorKey(index, key)];
      return message
        ? [{ href: `#${idOf(index, key)}`, text: `${weekdayName(hour.weekday as Weekday)}, ${label.toLowerCase()}: ${message}` }]
        : [];
    }),
  );

  return (
    <form noValidate onSubmit={handleSubmit} aria-labelledby={`${baseId}-title`} className={cn(sectionCard, "flex flex-col gap-6")}>
      <div>
        <h2 id={`${baseId}-title`} className="m-0 text-lg leading-[1.3] font-bold">
          {title}
        </h2>
        <p className={cn(rowMeta, "mt-2")}>{intro}</p>
      </div>
      <ErrorSummary id={`${baseId}-summary`} items={summary} version={version} />
      <ServerAlert message={change.error ?? (empty ? HOURS_MESSAGES.empty : null)} />

      <div>
        {WEEKDAYS.map(({ value: weekday, name }) => {
          const ranges = hours.flatMap((hour, index) => (hour.weekday === weekday ? [{ hour, index }] : []));
          return (
            <fieldset
              key={weekday}
              className={cn("m-0 grid min-w-0 gap-3 border-0 px-0 py-5 md:grid-cols-[11rem_minmax(0,1fr)]", listDivider)}
            >
              <legend className="sr-only">{name}</legend>
              <div className="flex items-center justify-between gap-2 md:h-13">
                <span aria-hidden="true" className="text-base leading-[normal] font-bold">
                  {name}
                </span>
                {ranges.length === 0 ? <span className={rowMeta}>{closedLabel}</span> : null}
              </div>
              <div className="flex min-w-0 flex-col gap-3">
                {ranges.map(({ hour, index }) => {
                  const rangeError = errors[hourErrorKey(index, "startsAt")] ?? errors[hourErrorKey(index, "endsAt")];
                  return (
                    <div key={index} className="flex flex-col gap-2">
                      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2">
                        {TIMES.map(({ key, label }) => (
                          <DateControl
                            key={key}
                            id={idOf(index, key)}
                            type="time"
                            aria-label={`${name}, ${label.toLowerCase()}`}
                            aria-invalid={errors[hourErrorKey(index, key)] ? true : undefined}
                            aria-describedby={rangeError ? `${baseId}-${index}-error` : undefined}
                            value={hour[key]}
                            onChange={(event) =>
                              update(hours.map((other, at) => (at === index ? { ...other, [key]: event.target.value } : other)))
                            }
                          />
                        ))}
                        <button
                          type="button"
                          aria-label={`Quitar las horas de ${hour.startsAt || "sin inicio"} a ${hour.endsAt || "sin fin"} del ${name.toLowerCase()}`}
                          onClick={() => update(hours.filter((_, at) => at !== index))}
                          className={iconButton}
                        >
                          <XIcon aria-hidden="true" className="size-4" />
                        </button>
                      </div>
                      {rangeError ? (
                        <p id={`${baseId}-${index}-error`} className={fieldError}>
                          {rangeError}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
                <div className={cn("flex flex-wrap items-center gap-x-6 gap-y-2", ranges.length === 0 && "md:min-h-13")}>
                  <button
                    type="button"
                    aria-label={`Agregar horas al ${name.toLowerCase()}`}
                    onClick={() => update([...hours, newRange(weekday, ranges.length === 0)].sort((a, b) => compareSlots(a as Slot, b as Slot)))}
                    className={cn(textButton, "inline-flex items-center gap-1.5")}
                  >
                    <PlusIcon aria-hidden="true" className="size-4" />
                    Agregar horas
                  </button>
                  {ranges.length ? (
                    <button
                      type="button"
                      aria-label={`Usar las horas del ${name.toLowerCase()} toda la semana`}
                      onClick={() => update(copyToWeek(hours, weekday))}
                      className={textButton}
                    >
                      Usar toda la semana
                    </button>
                  ) : null}
                </div>
              </div>
            </fieldset>
          );
        })}
      </div>
      <FormActions>
        <BusyButton pending={change.pending}>Guardar horario</BusyButton>
      </FormActions>
      {change.dialog}
    </form>
  );
}
