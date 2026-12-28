"use client";

import { cn } from "cn";
import { ChevronDownIcon, Loader2Icon } from "lucide-react";
import { useEffect, useRef } from "react";

import {
  fieldControl,
  fieldError,
  fieldLabel,
  loadErrorCard,
  loadErrorTitle,
  optionalTag,
  primaryButton,
  requiredTag,
} from "./styles";

/*
 * Form pieces shared by the admin athlete forms (S7 "deportista crear", S8 profile):
 * labeled field with the "Obligatorio" / "Opcional" tag and its inline error, the
 * select with the designed chevron, the error summary that links to every field, the
 * server alert and the busy submit button.
 */

export const SUMMARY_TITLE = "Revisa los campos marcados:";

export function Field({
  id,
  label,
  required,
  tag,
  error,
  children,
}: {
  id: string;
  label: string;
  required: boolean;
  /** Replaces the "Obligatorio" / "Opcional" tag (e.g. "Cargado por el club"). */
  tag?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className={fieldLabel}>
          {label}
        </label>
        <span aria-hidden="true" className={required && !tag ? requiredTag : optionalTag}>
          {tag ?? (required ? "Obligatorio" : "Opcional")}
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

/** Server failure alert; takes focus when it appears. */
export function ServerAlert({ message }: { message: string | null }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (message) ref.current?.focus();
  }, [message]);
  if (!message) return null;
  return (
    <div ref={ref} role="alert" tabIndex={-1} className={cn(loadErrorCard, "outline-none")}>
      <p className={loadErrorTitle}>{message}</p>
    </div>
  );
}

/** Error summary shown on submit, linking to every invalid field; takes focus. */
export function ErrorSummary({
  id,
  items,
  version,
}: {
  id: string;
  items: Array<{ href: string; text: string }>;
  /** Changes on every submit so focus moves back to the summary. */
  version: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (version > 0) ref.current?.focus();
  }, [version]);
  if (!items.length) return null;
  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      aria-labelledby={id}
      className={cn(loadErrorCard, "outline-none")}
    >
      <p id={id} className={loadErrorTitle}>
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
}

export function BusyButton({
  pending,
  className,
  children,
  ...props
}: React.ComponentProps<"button"> & { pending: boolean }) {
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending || undefined}
      className={cn(primaryButton, "w-full md:w-auto", className)}
      {...props}
    >
      {pending ? (
        <Loader2Icon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
      ) : null}
      {children}
    </button>
  );
}
