"use client";

import { cn } from "cn";
import { useId, useState } from "react";

import { BusyButton, Field, FormActions, SelectControl, ServerAlert, controlA11y } from "@/components/admin/athletes/form-parts";
import { sectionCard } from "@/components/admin/athletes/styles";
import { UsualWeek } from "@/components/schedule/usual-week";
import type { Slot } from "@/lib/groups/week";
import type { CoachWeek, CoachWeekSource, ConfirmableAction, HourValues } from "@/lib/hours/hours";

import { useConfirmedChange } from "./confirmed-change";
import { WeeklyHoursForm } from "./weekly-hours-form";

/*
 * When a coach takes personalized classes (ADR-0038, L81). She follows the academy without
 * anybody loading her hours; the admin can give her some of her own or take her out. No
 * artboard: the fields and rows of the other admin screens.
 */

export const SOURCES: Record<CoachWeekSource, { label: string; hint: string }> = {
  academy: {
    label: "En todo el horario de la academia",
    hint: "Si la academia cierra o cambia su horario, el del entrenador cambia igual.",
  },
  own: { label: "Solo en algunas horas", hint: "Solo cuentan las horas en que la academia abre." },
  none: { label: "No da personalizadas", hint: "Al asignar una clase personalizada te avisamos que no las da." },
};
const isSource = (value: string): value is CoachWeekSource => value in SOURCES;

export function CoachWeekForm({
  week,
  academy,
  saveSource,
  saveHours,
}: {
  week: CoachWeek;
  /** Usual week of the academy: what she has while she follows it, and where her own hours start from. */
  academy: readonly Slot[];
  saveSource: ConfirmableAction<Exclude<CoachWeekSource, "own">>;
  saveHours: ConfirmableAction<HourValues[]>;
}) {
  const [source, setSource] = useState(week.source);
  const change = useConfirmedChange({ action: saveSource, success: "Horario guardado" });
  const id = useId();

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (source !== "own") change.submit(source);
  }

  return (
    <>
      <form noValidate onSubmit={handleSubmit} className={cn(sectionCard, "@container flex flex-col gap-6")}>
        <ServerAlert message={change.error} />
        <Field id={id} label="Cuándo da personalizadas" required hint={SOURCES[source].hint}>
          <SelectControl
            {...controlA11y(id, { hint: true, required: true })}
            value={source}
            disabled={change.pending}
            onChange={(event) => {
              if (isSource(event.target.value)) setSource(event.target.value);
              change.clearError();
            }}
          >
            {Object.entries(SOURCES).map(([value, { label }]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </SelectControl>
        </Field>
        {source === "academy" ? <UsualWeek hours={academy} closedLabel="Cerrado" /> : null}
        {source === "own" || source === week.source ? null : (
          <FormActions>
            <BusyButton pending={change.pending}>Guardar horario</BusyButton>
          </FormActions>
        )}
        {change.dialog}
      </form>
      {source === "own" ? (
        <WeeklyHoursForm
          hours={week.source === "own" ? week.hours : academy}
          title="Horas del entrenador"
          intro="Quita o cambia las que no da. Si después cambia el horario de la academia, estas horas se quedan como las dejes."
          closedLabel="No da clases"
          action={saveHours}
        />
      ) : null}
    </>
  );
}
