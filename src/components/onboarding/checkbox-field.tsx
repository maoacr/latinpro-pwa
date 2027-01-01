import { cn } from "cn";

import { Checkbox } from "@/components/ui/checkbox";

import { checkboxLabel, fieldError } from "./styles";

/** Something somebody accepts or declares: 24 px checkbox, its sentence, a hint and its error. */
export function CheckboxField({
  id,
  label,
  checked,
  error,
  onChange,
  hint,
}: {
  id: string;
  label: string;
  checked: boolean;
  error?: string;
  onChange: (checked: boolean) => void;
  hint?: string;
}) {
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ");
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-start gap-3">
        <Checkbox
          id={id}
          checked={checked}
          onCheckedChange={(value) => onChange(value === true)}
          aria-required="true"
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className="mt-0.5 size-6 rounded-[0.5rem]"
        />
        <label htmlFor={id} className={cn(checkboxLabel, "cursor-pointer")}>
          {label}
        </label>
      </div>
      {hint ? (
        <p id={`${id}-hint`} className="m-0 pl-9 text-[0.8125rem] leading-[1.45] text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className={cn(fieldError, "pl-9")}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
