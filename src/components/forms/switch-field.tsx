import { cn } from "cn";

import { Switch } from "@/components/ui/switch";

import { fieldError, fieldHint, fieldLabel } from "./styles";

/** A question that a switch turns on, with the question on the left and the switch on the right. */
export function SwitchField({
  id,
  label,
  hint,
  error,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  error?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <label htmlFor={id} className={cn(fieldLabel, "cursor-pointer")}>
          {label}
        </label>
        {error ? (
          <p id={`${id}-error`} className={fieldError}>
            {error}
          </p>
        ) : null}
        <p id={`${id}-hint`} className={fieldHint}>
          {hint}
        </p>
      </div>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onChange}
        aria-invalid={error ? true : undefined}
        aria-describedby={[error && `${id}-error`, `${id}-hint`].filter(Boolean).join(" ")}
      />
    </div>
  );
}
