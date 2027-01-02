"use client";

import { useId, useState } from "react";

import { useNavigate } from "@/components/navigation/use-navigate";
import { fieldControl, fieldLabel } from "@/components/onboarding/styles";

/** Month filter of the admin inbox (L61): navigates to the given URL of each option. */
export function MonthFilter({
  value,
  options,
}: {
  value: string;
  options: readonly { value: string; label: string; href: string }[];
}) {
  const { pending, push } = useNavigate();
  const [chosen, setChosen] = useState(value);
  const id = useId();
  return (
    <div className="flex flex-col gap-2 md:w-64">
      <label htmlFor={id} className={fieldLabel}>
        Mes
      </label>
      <select
        id={id}
        // What she chose shows at once, not when its payments arrive.
        value={pending ? chosen : value}
        className={fieldControl}
        onChange={(event) => {
          const option = options.find((entry) => entry.value === event.target.value);
          if (!option) return;
          setChosen(option.value);
          push(option.href);
        }}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
