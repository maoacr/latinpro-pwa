"use client";

import { forwardRef } from "react";

import { cn } from "cn";

import { errorCard, errorTitle, secondaryButton } from "./styles";

/*
 * Alerts of the "Primer ingreso" forms: the error summary that links to every field and the
 * server failure. The fields are the ones of every form (components/forms).
 */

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
              className="type-meta leading-normal font-medium text-foreground underline underline-offset-3"
            >
              {item.text}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
});

/** The installed app has no button of the browser to load the page again. */
export const RELOAD = "Volver a cargar";

export const ServerAlert = forwardRef<HTMLDivElement, { message: string; reload?: string }>(function ServerAlert(
  { message, reload = RELOAD },
  ref,
) {
  return (
    <div ref={ref} role="alert" tabIndex={-1} className={errorCard}>
      <p className={errorTitle}>{message}</p>
      <button type="button" onClick={() => window.location.reload()} className={cn(secondaryButton, "w-full md:w-fit")}>
        {reload}
      </button>
    </div>
  );
});
