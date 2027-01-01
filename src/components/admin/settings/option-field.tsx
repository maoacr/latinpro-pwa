"use client";

import { useId } from "react";

import { Field, SelectControl, controlA11y } from "@/components/forms/field";

type Option = { value: number; label: string };

/** A value of the academy chosen among a few. One set by hand in the database is shown, and can be kept. */
export function OptionField({
  label,
  options,
  stored,
  value,
  hint,
  onChange,
}: {
  label: string;
  options: readonly Option[];
  /** What the database has. */
  stored: number;
  value: number;
  hint?: string;
  onChange: (value: number) => void;
}) {
  const id = useId();
  const known = options.some((option) => option.value === stored);
  return (
    <Field id={id} label={label} required hint={hint}>
      <SelectControl
        {...controlA11y(id, { hint: Boolean(hint), required: true })}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      >
        {known ? null : <option value={stored}>{stored}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </SelectControl>
    </Field>
  );
}
