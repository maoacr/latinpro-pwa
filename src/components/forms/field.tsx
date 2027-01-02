import { cn } from "cn";
import { CalendarIcon, ChevronDownIcon, ClockIcon } from "lucide-react";

import { Checkbox } from "@/components/ui/checkbox";

import { fieldControl, fieldError, fieldHint, fieldLabel, optionalTag, requiredTag } from "./styles";

/*
 * Layout of every form: `FieldGrid` places the fields and `Field` is one of them.
 *
 * A field has two rows, the label and the control with its messages. Inside a FieldGrid the
 * fields of a line share those rows (subgrid), so their controls always start at the same
 * height, also when one label wraps or one field shows an error.
 */

const fieldRows = "row-span-2 grid min-w-0 grid-cols-1 grid-rows-subgrid gap-y-2";

/** aria attributes of a control described by its error and its hint. */
export function controlA11y(
  id: string,
  { error, hint, required }: { error?: string; hint?: boolean; required?: boolean },
) {
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean);
  return {
    id,
    "aria-required": required ? (true as const) : undefined,
    "aria-invalid": error ? (true as const) : undefined,
    "aria-describedby": describedBy.length ? describedBy.join(" ") : undefined,
  };
}

export type FieldProps = {
  id: string;
  label: React.ReactNode;
  required: boolean;
  /** Replaces the "Obligatorio" / "Opcional" tag (e.g. "Cargado por el club"). */
  tag?: string;
  hint?: string | null;
  error?: string;
  /** Announces the error when it appears: for forms without an error summary that takes focus. */
  announceError?: boolean;
  /** In a grid that keeps two columns on a phone, takes the whole line there. */
  wide?: boolean;
  children: React.ReactNode;
};

export function Field({ id, label, required, tag, hint, error, announceError, wide, children }: FieldProps) {
  return (
    <div data-slot="field" className={cn(fieldRows, wide && "col-span-2 @md:col-span-1")}>
      <div className="flex items-end justify-between gap-2">
        <label id={`${id}-label`} htmlFor={id} className={cn(fieldLabel, "min-w-0")}>
          {label}
        </label>
        <span aria-hidden="true" className={required && !tag ? requiredTag : optionalTag}>
          {tag ?? (required ? "Obligatorio" : "Opcional")}
        </span>
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        {children}
        {hint ? (
          <p id={`${id}-hint`} className={fieldHint}>
            {hint}
          </p>
        ) : null}
        {error ? (
          <p id={`${id}-error`} role={announceError ? "alert" : undefined} className={fieldError}>
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}

const COLUMNS = {
  /** Two columns; a last field without a pair takes the whole line. */
  2: "@md:grid-cols-2 @md:[&>*:last-child:nth-child(odd)]:col-span-2",
  /** Two columns also on a phone, for short fields; a `wide` field fills the line there. */
  "2-compact": "grid-cols-2 @md:[&>*:last-child:nth-child(odd)]:col-span-2",
  /** Two columns on a phone and three from there on; a `wide` field fills the line on the phone. */
  3: "grid-cols-2 @md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)]",
} as const;

/** The columns follow the width of the form, not of the screen: a dialog is narrower. */
export function FieldGrid({
  columns = 2,
  children,
}: {
  columns?: keyof typeof COLUMNS;
  children: React.ReactNode;
}) {
  return (
    <div className="@container w-full min-w-0">
      <div data-slot="field-grid" className={cn("grid grid-cols-1 gap-4", COLUMNS[columns])}>{children}</div>
    </div>
  );
}

export function SelectControl({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <span className="relative block min-w-0">
      <select {...props} className={cn(fieldControl, "truncate pr-10", className)} />
      <ChevronDownIcon
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-4 my-auto size-4 text-muted-foreground"
      />
    </span>
  );
}

/**
 * Date and time inputs with the look of the select. The browser's own picker button stays on
 * top of the icon, invisible, so it still opens the picker (Firefox keeps its own icon).
 */
export function DateControl({
  type,
  className,
  ...props
}: Omit<React.ComponentProps<"input">, "type"> & { type: "date" | "time" }) {
  const Icon = type === "date" ? CalendarIcon : ClockIcon;
  return (
    <span className="relative block min-w-0">
      <input
        {...props}
        type={type}
        className={cn(
          fieldControl,
          "[&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-y-0 [&::-webkit-calendar-picker-indicator]:right-0 [&::-webkit-calendar-picker-indicator]:m-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-12 [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:p-0 [&::-webkit-calendar-picker-indicator]:opacity-0",
          "[&::-webkit-date-and-time-value]:m-0 [&::-webkit-date-and-time-value]:min-h-6 [&::-webkit-date-and-time-value]:text-left",
          className,
        )}
      />
      <Icon
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-4 my-auto size-4 text-muted-foreground supports-[-moz-appearance:none]:hidden"
      />
    </span>
  );
}

/** Text input with a fixed sign before the value ("#", "-"), as in a street address. */
export function PrefixedInput({
  prefix,
  className,
  ...props
}: React.ComponentProps<"input"> & { prefix: string }) {
  return (
    <span className="relative block min-w-0">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-4 flex items-center type-field font-medium text-muted-foreground"
      >
        {prefix}
      </span>
      <input {...props} className={cn(fieldControl, "pl-9", className)} />
    </span>
  );
}

/** Yes/no answer inside a FieldGrid: a box of the size of the other controls. */
export function CheckField({
  id,
  label,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className={fieldRows}>
      <div aria-hidden="true" />
      <div className="-mt-2 flex h-control items-center gap-3 rounded-inner border border-input bg-background/50 px-4 @md:mt-0">
        <Checkbox id={id} checked={checked} onCheckedChange={(value) => onChange(value === true)} />
        <label htmlFor={id} className={cn(fieldLabel, "flex flex-1 cursor-pointer items-center self-stretch")}>
          {label}
        </label>
      </div>
    </div>
  );
}
