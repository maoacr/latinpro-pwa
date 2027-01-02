import { cn } from "cn";
import { useId } from "react";

import { rowMeta, rowName } from "@/components/admin/athletes/styles";

import { optionMark, optionRow } from "./styles";

/** One choice of a list, with what has to be known before choosing it: an hour or a coach. */
export function OptionRow({
  name,
  value,
  label,
  details = [],
  checked,
  disabled = false,
  onChoose,
}: {
  /** Of the group of radios. */
  name: string;
  value: string;
  label: string;
  details?: readonly string[];
  checked: boolean;
  disabled?: boolean;
  onChoose: (value: string) => void;
}) {
  const id = useId();
  return (
    <label className={optionRow}>
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={() => onChoose(value)}
        aria-labelledby={`${id}-label`}
        aria-describedby={details.length ? `${id}-details` : undefined}
        className="peer sr-only"
      />
      <span aria-hidden="true" className={optionMark} />
      <span className="flex min-w-0 flex-col gap-1">
        <span id={`${id}-label`} className={cn(rowName, "leading-5", disabled && "text-muted-foreground")}>
          {label}
        </span>
        {details.length ? (
          <span id={`${id}-details`} className="flex flex-col gap-1">
            {details.map((text) => (
              <span key={text} className={cn(rowMeta, "break-words")}>
                {text}
              </span>
            ))}
          </span>
        ) : null}
      </span>
    </label>
  );
}
