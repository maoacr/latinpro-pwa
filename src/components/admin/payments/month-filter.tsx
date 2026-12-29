"use client";

import { useRouter } from "next/navigation";
import { useId } from "react";

import { fieldControl, fieldLabel } from "@/components/onboarding/styles";

/** Month filter of the admin inbox (L61): navigates to the given URL of each option. */
export function MonthFilter({
  value,
  options,
}: {
  value: string;
  options: readonly { value: string; label: string; href: string }[];
}) {
  const router = useRouter();
  const id = useId();
  return (
    <div className="flex flex-col gap-2 md:w-64">
      <label htmlFor={id} className={fieldLabel}>
        Mes
      </label>
      <select
        id={id}
        value={value}
        className={fieldControl}
        onChange={(event) => {
          const option = options.find((entry) => entry.value === event.target.value);
          if (option) router.push(option.href);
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
