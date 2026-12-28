"use client";

import { cn } from "cn";
import { ChevronDownIcon } from "lucide-react";
import { forwardRef } from "react";

import {
  errorCard,
  errorTitle,
  fieldControl,
  fieldError,
  fieldLabel,
  optionalTag,
  requiredTag,
} from "./styles";

/*
 * Field pieces of the "Primer ingreso" forms: label row with the designed tag
 * ("Obligatorio", "Opcional", "Cargado por el club"), the control, the inline error
 * linked with aria-describedby, and the error summary that links to every field.
 */

export type Tag = "required" | "optional" | "club";

const TAG_TEXT: Record<Tag, string> = {
  required: "Obligatorio",
  optional: "Opcional",
  club: "Cargado por el club",
};

export function Field({
  id,
  label,
  tag,
  error,
  children,
}: {
  id: string;
  label: string;
  tag: Tag;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className={fieldLabel}>
          {label}
        </label>
        <span aria-hidden="true" className={tag === "required" ? requiredTag : optionalTag}>
          {TAG_TEXT[tag]}
        </span>
      </div>
      {children}
      {error ? (
        <p id={`${id}-error`} className={fieldError}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** aria attributes of a control with an optional inline error. */
export function controlA11y(id: string, error: string | undefined, required: boolean) {
  return {
    id,
    "aria-required": required ? (true as const) : undefined,
    "aria-invalid": error ? (true as const) : undefined,
    "aria-describedby": error ? `${id}-error` : undefined,
  };
}

export function SelectControl(props: React.ComponentProps<"select">) {
  return (
    <span className="relative block">
      <select {...props} className={cn(fieldControl, "appearance-none pr-10")} />
      <ChevronDownIcon
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted-foreground"
      />
    </span>
  );
}

export const SUMMARY_TITLE = "Revisa los campos marcados:";

export const ErrorSummary = forwardRef<
  HTMLDivElement,
  { id: string; items: Array<{ href: string; text: string }> }
>(function ErrorSummary({ id, items }, ref) {
  return (
    <div ref={ref} role="alert" tabIndex={-1} aria-labelledby={id} className={errorCard}>
      <p id={id} className={errorTitle}>
        {SUMMARY_TITLE}
      </p>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {items.map((item) => (
          <li key={item.href}>
            <a
              href={item.href}
              className="text-sm leading-[1.5] font-medium text-foreground underline underline-offset-3"
            >
              {item.text}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
});

export const ServerAlert = forwardRef<HTMLDivElement, { message: string }>(function ServerAlert(
  { message },
  ref,
) {
  return (
    <div ref={ref} role="alert" tabIndex={-1} className={errorCard}>
      <p className={errorTitle}>{message}</p>
    </div>
  );
});
