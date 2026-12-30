"use client";

import { cn } from "cn";

import { DateControl, Field, FieldGrid, controlA11y } from "@/components/admin/athletes/form-parts";
import { fieldError, fieldLabel, requiredTag, segmentItem } from "@/components/admin/athletes/styles";
import {
  type GroupErrorKey,
  type GroupFieldErrors,
  type SlotFormValues,
  slotErrorKey,
} from "@/lib/groups/schema";
import { WEEKDAYS, type Weekday, weekdayName } from "@/lib/groups/week";

/*
 * Weekly schedule of the group form: the designed "Día" control as toggles, since a group
 * trains on several weekdays (ADR-0010), and the designed "Hora de inicio" plus the end
 * time for each chosen day. A new day starts with the times of the last one, because a
 * group usually keeps its time.
 */

const TIMES = [
  { key: "startsAt", label: "Hora de inicio" },
  { key: "endsAt", label: "Hora de fin" },
] as const;

export const slotFieldLabel = (weekday: number, time: "startsAt" | "endsAt") =>
  `${TIMES.find(({ key }) => key === time)?.label} del ${weekdayName(weekday as Weekday).toLowerCase()}`;

/** Slots after turning `weekday` on or off, in week order. */
export function toggleDay(slots: SlotFormValues[], weekday: Weekday): SlotFormValues[] {
  if (slots.some((slot) => slot.weekday === weekday)) {
    return slots.filter((slot) => slot.weekday !== weekday);
  }
  const last = slots.at(-1);
  return [...slots, { weekday, startsAt: last?.startsAt ?? "", endsAt: last?.endsAt ?? "" }].sort(
    (a, b) => a.weekday - b.weekday,
  );
}

export function SlotsField({
  slots,
  errors,
  idOf,
  onChange,
}: {
  slots: SlotFormValues[];
  errors: GroupFieldErrors;
  idOf: (key: GroupErrorKey) => string;
  /** `changed` is the error that the edit makes stale, or null when days changed. */
  onChange: (slots: SlotFormValues[], changed: GroupErrorKey | null) => void;
}) {
  const daysId = idOf("slots");

  function updateTime(index: number, time: "startsAt" | "endsAt", value: string) {
    onChange(
      slots.map((slot, position) => (position === index ? { ...slot, [time]: value } : slot)),
      slotErrorKey(index, time),
    );
  }

  return (
    <>
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span id={`${daysId}-label`} className={fieldLabel}>
            Días
          </span>
          <span aria-hidden="true" className={requiredTag}>
            Obligatorio
          </span>
        </div>
        <div
          id={daysId}
          role="group"
          tabIndex={-1}
          aria-labelledby={`${daysId}-label`}
          aria-describedby={errors.slots ? `${daysId}-error` : undefined}
          className="grid grid-cols-7 gap-1 rounded-full bg-primary-foreground/5 p-1"
        >
          {WEEKDAYS.map(({ value, short, name }) => {
            const selected = slots.some((slot) => slot.weekday === value);
            return (
              <button
                key={value}
                type="button"
                aria-label={name}
                aria-pressed={selected}
                onClick={() => onChange(toggleDay(slots, value), null)}
                className={cn(segmentItem(selected), "h-11 cursor-pointer justify-center border-0 px-0")}
              >
                {short}
              </button>
            );
          })}
        </div>
        {errors.slots ? (
          <p id={`${daysId}-error`} className={fieldError}>
            {errors.slots}
          </p>
        ) : null}
      </div>

      {slots.map((slot, index) => (
        <fieldset key={`${slot.weekday}-${index}`} className="m-0 min-w-0 border-0 p-0">
          <legend className="mb-3 p-0 text-base leading-[normal] font-bold">
            {weekdayName(slot.weekday as Weekday)}
          </legend>
          <FieldGrid>
            {TIMES.map(({ key, label }) => {
              const errorKey = slotErrorKey(index, key);
              const id = idOf(errorKey);
              return (
                <Field key={key} id={id} label={label} required error={errors[errorKey]}>
                  <DateControl
                    {...controlA11y(id, { error: errors[errorKey], required: true })}
                    type="time"
                    value={slot[key]}
                    onChange={(event) => updateTime(index, key, event.target.value)}
                  />
                </Field>
              );
            })}
          </FieldGrid>
        </fieldset>
      ))}
    </>
  );
}
