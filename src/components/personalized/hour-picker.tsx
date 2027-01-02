"use client";

import { cn } from "cn";
import Link from "@/components/navigation/app-link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { toast } from "sonner";

import { BusyButton, Field, FormActions, SelectControl, ServerAlert, controlA11y } from "@/components/admin/athletes/form-parts";
import { note, secondaryButton, sectionCard } from "@/components/admin/athletes/styles";
import { fieldError, fieldHint, fieldLabel, requiredTag } from "@/components/forms/styles";
import {
  type BookAction,
  type BookableHours,
  type BookingResult,
  type ChosenHour,
  bookingMessage,
  count,
  daysOf,
  endOf,
  hoursOf,
  isFree,
  relativeDay,
} from "@/lib/personalized/classes";

import { hourGrid, hourOption } from "./styles";

/*
 * "Admin · movil|tablet|escritorio · agendar": Entrenador, Fecha and Hora, with only what is
 * free (ADR-0038). The athlete books with it, the admin books for her, and both move a
 * class with it. The hours are offered instead of typed, so nobody has to guess them.
 */

export const COACH_REQUIRED = "Elige el entrenador.";
export const DATE_REQUIRED = "Elige la fecha.";
export const HOUR_REQUIRED = "Elige la hora.";
export const NO_HOURS = "No hay horas libres por ahora. Escríbele a la academia para buscar una.";

type Errors = Partial<Record<"coachId" | "date" | "startsAt", string>>;

type Props = {
  hours: BookableHours;
  /** "YYYY-MM-DD" in Bogotá. */
  today: string;
  /** Also the main button. */
  submitLabel: string;
  /** Toast text. */
  success: string;
  action: BookAction;
  cancelHref: string;
  /** Where it goes once saved. */
  doneHref: string;
  /** The coach of the class being moved. */
  initialCoachId?: string;
};

export function HourPicker({ hours, today, submitLabel, success, action, cancelHref, doneHref, initialCoachId }: Props) {
  const router = useRouter();
  const id = useId();
  const { coaches, classMinutes, noticeHours } = hours;
  const [pick, setPick] = useState<ChosenHour>(() => ({
    coachId: coaches.find((coach) => coach.id === initialCoachId || coaches.length === 1)?.id ?? "",
    date: "",
    startsAt: "",
  }));
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  // The list can be read again with the choice made: what is no longer free is not chosen.
  const date = daysOf(coaches, pick.coachId).some((day) => day.date === pick.date) ? pick.date : "";
  const startsAt = isFree(coaches, { ...pick, date }) ? pick.startsAt : "";
  const chosen: ChosenHour = { coachId: pick.coachId, date, startsAt };
  const coach = coaches.find((option) => option.id === chosen.coachId);

  function change(next: Partial<ChosenHour>) {
    setPick({ ...chosen, ...next });
    setErrors({});
    setServerError(null);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const missing: Errors = {
      ...(chosen.coachId ? {} : { coachId: COACH_REQUIRED }),
      ...(chosen.coachId && !chosen.date ? { date: DATE_REQUIRED } : {}),
      ...(chosen.date && !chosen.startsAt ? { startsAt: HOUR_REQUIRED } : {}),
    };
    setErrors(missing);
    const [field] = Object.keys(missing);
    if (field) {
      const target = document.getElementById(`${id}-${field}`);
      (field === "startsAt" ? target?.querySelector("input") : target)?.focus();
      return;
    }

    setPending(true);
    setServerError(null);
    let result: BookingResult;
    try {
      result = await action(chosen);
    } catch {
      result = { status: "error" };
    }
    setPending(false);
    if (result.status === "saved") {
      toast.success(success);
      router.push(doneHref);
      return;
    }
    setServerError(bookingMessage(result.status, noticeHours));
    // Somebody else may have taken it: the free hours are read again.
    router.refresh();
  }

  if (coaches.length === 0) {
    return (
      <>
        <p role="note" className={cn(note, "m-0")}>
          {NO_HOURS}
        </p>
        <FormActions>
          <Link href={cancelHref} className={cn(secondaryButton, "w-full md:w-auto")}>
            Volver
          </Link>
        </FormActions>
      </>
    );
  }

  return (
    <form noValidate onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-6">
      <ServerAlert message={serverError} />
      <section className={cn(sectionCard, "@container flex flex-col gap-4")} aria-label="Elige la hora">
        <Field id={`${id}-coachId`} label="Entrenador" required error={errors.coachId} announceError>
          <SelectControl
            {...controlA11y(`${id}-coachId`, { error: errors.coachId, required: true })}
            value={chosen.coachId}
            onChange={(event) => change({ coachId: event.target.value })}
          >
            <option value="">Elige el entrenador</option>
            {coaches.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </SelectControl>
        </Field>
        <Field id={`${id}-date`} label="Fecha" required error={errors.date} announceError>
          <SelectControl
            {...controlA11y(`${id}-date`, { error: errors.date, required: true })}
            value={chosen.date}
            disabled={!coach}
            onChange={(event) => change({ date: event.target.value })}
          >
            <option value="">{coach ? "Elige la fecha" : "Primero elige el entrenador"}</option>
            {daysOf(coaches, chosen.coachId).map((day) => (
              <option key={day.date} value={day.date}>
                {`${relativeDay(day.date, today)} · ${count(day.hours.length, "hora libre", "horas libres")}`}
              </option>
            ))}
          </SelectControl>
        </Field>
        {chosen.date ? (
          <fieldset
            id={`${id}-startsAt`}
            className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0"
            aria-describedby={errors.startsAt ? `${id}-startsAt-error` : undefined}
          >
            <legend className="mb-2 flex w-full items-end justify-between gap-2 p-0">
              <span className={fieldLabel}>Hora</span>
              <span aria-hidden="true" className={requiredTag}>
                Obligatorio
              </span>
            </legend>
            <div className={hourGrid}>
              {hoursOf(coaches, chosen.coachId, chosen.date).map((hour) => (
                <label key={hour} className={hourOption}>
                  <input
                    type="radio"
                    name={`${id}-hour`}
                    value={hour}
                    checked={chosen.startsAt === hour}
                    onChange={() => change({ startsAt: hour })}
                    aria-label={`${hour} a ${endOf(hour, classMinutes)}`}
                    className="sr-only"
                  />
                  <span aria-hidden="true">{hour}</span>
                </label>
              ))}
            </div>
            {errors.startsAt ? (
              <p id={`${id}-startsAt-error`} role="alert" className={fieldError}>
                {errors.startsAt}
              </p>
            ) : null}
            <p aria-live="polite" className={fieldHint}>
              {chosen.startsAt && coach
                ? `${relativeDay(chosen.date, today)} · ${chosen.startsAt} a ${endOf(chosen.startsAt, classMinutes)} · con ${coach.name}`
                : null}
            </p>
          </fieldset>
        ) : null}
      </section>
      <FormActions>
        <BusyButton pending={pending}>{submitLabel}</BusyButton>
        <Link href={cancelHref} className={cn(secondaryButton, "w-full md:w-auto")}>
          Cancelar
        </Link>
      </FormActions>
    </form>
  );
}
