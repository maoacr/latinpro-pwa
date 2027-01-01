import { cn } from "cn";
import { CheckIcon } from "lucide-react";

import { indicatorChosen, indicatorIdle, optionChosen, optionIdle, optionRow } from "@/components/plans/styles";

import { fieldError, fieldHint } from "./styles";

export type Option<V extends string> = { value: V; label: string; meta?: string; disabled?: boolean };

/** One answer out of a few, with the rows of "elegir plan". None is chosen before. */
export function OptionRows<V extends string>({
  id,
  label,
  options,
  value,
  error,
  hint,
  onChange,
}: {
  /** Of the first option, where the error summary takes her. */
  id: string;
  label: string;
  options: readonly Option<V>[];
  value: V | "";
  error?: string;
  hint?: string;
  onChange: (value: V) => void;
}) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [error && errorId, hint && hintId].filter(Boolean).join(" ") || undefined;
  return (
    <div className="flex flex-col gap-4">
      <div
        role="radiogroup"
        aria-label={label}
        aria-required="true"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className="flex flex-col gap-4"
      >
        {options.map((option, index) => {
          const isChosen = value === option.value;
          return (
            <label
              key={option.value}
              className={cn(
                optionRow,
                isChosen ? optionChosen : optionIdle,
                option.disabled && "cursor-not-allowed opacity-60",
              )}
            >
              <span className="flex min-w-0 flex-col gap-1">
                <span className="text-[0.9375rem] leading-[1.45] font-semibold break-words">{option.label}</span>
                {option.meta ? <span className={fieldHint}>{option.meta}</span> : null}
              </span>
              <input
                id={index === 0 ? id : undefined}
                type="radio"
                name={id}
                value={option.value}
                checked={isChosen}
                disabled={option.disabled}
                onChange={() => onChange(option.value)}
                className="sr-only"
              />
              {isChosen ? (
                <span aria-hidden="true" className={indicatorChosen}>
                  <CheckIcon className="size-3.5" strokeWidth={3} />
                </span>
              ) : (
                <span aria-hidden="true" className={indicatorIdle} />
              )}
            </label>
          );
        })}
      </div>
      {error ? (
        <p id={errorId} className={fieldError}>
          {error}
        </p>
      ) : null}
      {hint ? (
        <p id={hintId} className={fieldHint}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}
