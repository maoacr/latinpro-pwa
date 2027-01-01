import { cn } from "cn";

import { Field, FieldGrid, SelectControl, controlA11y } from "@/components/forms/field";
import {
  type InjuryField,
  type InjuryValues,
  MONTH_OPTIONS,
  changeInjury,
  dayOptions,
  yearOptions,
} from "@/lib/health/injuries";

import { fieldControl, fieldGroup, linkButton } from "./styles";

/** Path of a field of an injury, in the errors and in its id. */
export const injuryPath = (index: number, field: InjuryField) => `injuries.${index}.${field}`;

/** One injury of the list: its name, and its date as far as she remembers. */
export function InjuryFields({
  index,
  injury,
  today,
  birthDate,
  errors,
  idOf,
  onChange,
  onRemove,
}: {
  index: number;
  injury: InjuryValues;
  today: string;
  birthDate: string | null;
  errors: Record<string, string | undefined>;
  idOf: (field: string) => string;
  onChange: (injury: InjuryValues, field: InjuryField) => void;
  /** Missing when it is the only one: for that there is the switch. */
  onRemove?: () => void;
}) {
  const title = `Lesión ${index + 1}`;
  const control = (field: InjuryField, required: boolean) => ({
    ...controlA11y(idOf(injuryPath(index, field)), { error: errors[injuryPath(index, field)], required }),
    value: injury[field],
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      onChange(changeInjury(injury, field, event.target.value), field),
  });
  const field = (name: InjuryField, label: string, required: boolean) => ({
    id: idOf(injuryPath(index, name)),
    label,
    required,
    error: errors[injuryPath(index, name)],
  });
  const days = dayOptions(injury);
  return (
    <fieldset aria-label={title} className={cn(fieldGroup, "flex flex-col gap-4 border-t border-primary-foreground/8 pt-4")}>
      <div className="flex min-h-6 items-center justify-between gap-4">
        <p className="m-0 flex-1 text-[0.9375rem] leading-[normal] font-semibold">{title}</p>
        {onRemove ? (
          <button type="button" onClick={onRemove} aria-label={`Quitar lesión ${index + 1}`} className={cn(linkButton, "min-h-6 shrink-0")}>
            Quitar
          </button>
        ) : null}
      </div>
      <FieldGrid>
        <Field {...field("name", "Nombre de la lesión", true)}>
          <input
            {...control("name", true)}
            type="text"
            autoComplete="off"
            placeholder="Ej.: esguince de tobillo derecho"
            className={fieldControl}
          />
        </Field>
      </FieldGrid>
      <FieldGrid columns={3}>
        <Field {...field("month", "Mes", true)} wide>
          <SelectControl {...control("month", true)}>
            <option value="">Elige el mes</option>
            {MONTH_OPTIONS.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </SelectControl>
        </Field>
        <Field {...field("year", "Año", true)}>
          <SelectControl {...control("year", true)}>
            <option value="">Año</option>
            {yearOptions(today, birthDate).map((year) => (
              <option key={year}>{year}</option>
            ))}
          </SelectControl>
        </Field>
        <Field {...field("day", "Día", false)}>
          <SelectControl {...control("day", false)} disabled={!days.length} className="disabled:opacity-50">
            <option value="">Día</option>
            {days.map((day) => (
              <option key={day} value={day}>
                {Number(day)}
              </option>
            ))}
          </SelectControl>
        </Field>
      </FieldGrid>
    </fieldset>
  );
}
