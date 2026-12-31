"use client";

import { cn } from "cn";

import { fieldError, fieldLabel, requiredTag, rowMeta, segmentItem } from "@/components/admin/athletes/styles";
import { GROUP_LEVEL_OPTIONS } from "@/lib/training/scope";

/*
 * Levels of the group form (L84): the designed "Nivel" as toggles, since every level that
 * trains at those hours goes in the same group. No artboard has more than one: it follows
 * the toggles of "Días", in rows, because the names do not fit in one line of a phone.
 */

export const LEVELS_HINT = "Elige todos los que entrenan juntos en este horario. Cada deportista sigue viendo solo los paquetes de su nivel.";

export function LevelsField({
  id,
  label,
  values,
  error,
  onChange,
}: {
  id: string;
  label: string;
  /** Values of GROUP_LEVEL_OPTIONS. */
  values: readonly string[];
  error?: string;
  onChange: (values: string[]) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span id={`${id}-label`} className={fieldLabel}>
          {label}
        </span>
        <span aria-hidden="true" className={requiredTag}>
          Obligatorio
        </span>
      </div>
      <div
        id={id}
        role="group"
        tabIndex={-1}
        aria-labelledby={`${id}-label`}
        aria-describedby={[error ? `${id}-error` : null, `${id}-hint`].filter(Boolean).join(" ")}
        className="grid grid-cols-3 gap-1 rounded-3xl bg-primary-foreground/5 p-1 sm:grid-cols-4 lg:grid-cols-7 lg:rounded-full"
      >
        {GROUP_LEVEL_OPTIONS.map(({ value, label: name }) => {
          const selected = values.includes(value);
          return (
            <button
              key={value}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(selected ? values.filter((item) => item !== value) : [...values, value])}
              className={cn(segmentItem(selected), "h-11 cursor-pointer justify-center border-0 px-0")}
            >
              {name}
            </button>
          );
        })}
      </div>
      {error ? (
        <p id={`${id}-error`} className={fieldError}>
          {error}
        </p>
      ) : null}
      <p id={`${id}-hint`} className={rowMeta}>
        {LEVELS_HINT}
      </p>
    </div>
  );
}
