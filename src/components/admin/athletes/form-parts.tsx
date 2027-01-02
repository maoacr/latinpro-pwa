"use client";

import { cn } from "cn";
import { Loader2Icon } from "lucide-react";
import { useEffect, useRef } from "react";

import { loadErrorCard, loadErrorTitle, primaryButton } from "./styles";

export { CheckField, DateControl, Field, FieldGrid, SelectControl, controlA11y } from "@/components/forms/field";

/*
 * Form pieces shared by the admin forms: the fields of components/forms, the error summary
 * that links to every field, the server alert, the row of buttons and the busy submit.
 */

export const SUMMARY_TITLE = "Revisa los campos marcados:";

/** Server failure alert, with what to do about it; takes focus when it appears. */
export function ServerAlert({ message, children }: { message: string | null; children?: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (message) ref.current?.focus();
  }, [message]);
  if (!message) return null;
  return (
    <div ref={ref} role="alert" tabIndex={-1} className={cn(loadErrorCard, "outline-none")}>
      <p className={loadErrorTitle}>{message}</p>
      {children}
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
              className="type-meta leading-normal font-medium text-foreground underline underline-offset-3"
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

/** Buttons that close a form: the main one first, side by side from tablet on. */
export function FormActions({ children }: { children: React.ReactNode }) {
  return <div className="mt-2 flex flex-col gap-3 md:flex-row">{children}</div>;
}
