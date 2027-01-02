"use client";

import { cn } from "cn";
import Link from "@/components/navigation/app-link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { toast } from "sonner";

import { BusyButton, FormActions, ServerAlert } from "@/components/admin/athletes/form-parts";
import { note, secondaryButton, sectionCard, warningNote } from "@/components/admin/athletes/styles";
import { fieldError, fieldHint, fieldLabel, requiredTag } from "@/components/forms/styles";
import {
  type BookingCalendar,
  type CalendarHour,
  canPick,
  findHour,
  firstDay,
  freeHours,
  freeLabel,
  groupsAt,
  hasOpenHours,
} from "@/lib/personalized/calendar";
import { type BookAction, type BookingResult, bookingMessage, count, endOf, relativeDay } from "@/lib/personalized/classes";
import { ADMIN_PERSONALIZED } from "@/lib/personalized/paths";

import { BookingMonth } from "./booking-month";
import { OptionRow } from "./option-row";
import { optionList } from "./styles";

/*
 * Books an hour of the academy (ADR-0038, L109): a day in the calendar and one of its hours. Nobody
 * chooses the coach here, the academy assigns her later. Each hour says which groups train then, only
 * so she knows. The athlete books with it, an admin books for her, and both move a class with it.
 */

export const HOUR_REQUIRED = "Elige la hora.";
export const NO_HOURS = "No hay horas libres por ahora. Escríbele a la academia para buscar una.";
export const ABOUT_GROUPS = "Aunque haya clase de grupo puedes agendar: la academia te asigna el entrenador.";
export const ABOUT_COACH = "El entrenador lo asignas después, en el detalle de la clase.";

export type PickerReader = "athlete" | "admin";

/** Why an hour cannot be chosen, or what to know about it. */
function stateText({ state, booked = 0 }: CalendarHour, reader: PickerReader): string | null {
  const isAdmin = reader === "admin";
  switch (state) {
    case "hers":
      return isAdmin ? "Ya tiene clase a esa hora" : "Ya tienes clase a esa hora";
    case "current":
      return "Es la hora de ahora";
    case "full":
      return isAdmin ? `Lleno: ${count(booked, "personalizada", "personalizadas")}` : "Lleno";
    case "free":
      return booked ? count(booked, "personalizada agendada", "personalizadas agendadas") : null;
  }
}

type Props = {
  calendar: BookingCalendar;
  /** An admin also chooses the hours that are full, after a warning. */
  reader: PickerReader;
  /** "YYYY-MM-DD" in Bogotá. */
  today: string;
  /** Also the main button. */
  submitLabel: string;
  /** Toast text. */
  success: string;
  action: BookAction;
  cancelHref: string;
  /** Where it goes once saved. An admin goes to the class, to assign its coach. */
  doneHref: string;
};

export function HourPicker({ calendar, reader, today, submitLabel, success, action, cancelHref, doneHref }: Props) {
  const router = useRouter();
  const id = useId();
  const isAdmin = reader === "admin";
  const [pick, setPick] = useState({ date: firstDay(calendar, isAdmin) ?? "", startsAt: "" });
  const [error, setError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  // The calendar can be read again with the choice made: what somebody else took is not chosen.
  const day = calendar.days.find(({ date }) => date === pick.date);
  const date = day?.date ?? firstDay(calendar, isAdmin) ?? "";
  const hours = (day ?? calendar.days.find((item) => item.date === date))?.hours ?? [];
  const hour = findHour(calendar, { date, startsAt: pick.startsAt }, isAdmin);
  const overLimit = hour?.state === "full";

  function change(next: { date: string; startsAt: string }) {
    setPick(next);
    setError(null);
    setServerError(null);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (!hour) {
      setError(HOUR_REQUIRED);
      document.getElementById(`${id}-hours`)?.querySelector<HTMLInputElement>("input:enabled")?.focus();
      return;
    }

    setPending(true);
    setServerError(null);
    let result: BookingResult;
    try {
      result = await action({ date, startsAt: hour.startsAt, ...(overLimit ? { overLimit } : {}) });
    } catch {
      result = { status: "error" };
    }
    setPending(false);
    if (result.status === "saved") {
      toast.success(success);
      router.push(isAdmin && result.classId ? ADMIN_PERSONALIZED.detail(result.classId) : doneHref);
      return;
    }
    setServerError(bookingMessage(result.status, calendar.noticeHours));
    // Somebody else may have taken it: the hours are read again.
    router.refresh();
  }

  if (!hasOpenHours(calendar, isAdmin)) {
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

  const end = (startsAt: string) => endOf(startsAt, calendar.classMinutes);
  const details = (option: CalendarHour) => {
    const groups = groupsAt(calendar, { date, startsAt: option.startsAt, endsAt: end(option.startsAt) });
    return [stateText(option, reader), groups.length ? `Clase de grupo: ${groups.join(", ")}` : null].filter((text) => text !== null);
  };
  const dayText = relativeDay(date, today);

  return (
    <form noValidate onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-section">
      <ServerAlert message={serverError} />
      <section className={cn(sectionCard, "@container")} aria-label="Elige el día y la hora">
        <div className="grid gap-stack @3xl:gap-x-8 @3xl:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
        <BookingMonth
          calendar={calendar}
          today={today}
          isAdmin={isAdmin}
          value={date}
          // The same hour of another day, when it is free there.
          onChange={(next) => change({ date: next, startsAt: pick.startsAt })}
        />
        <fieldset
          id={`${id}-hours`}
          className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0"
          aria-describedby={error ? `${id}-error` : undefined}
        >
          <legend className="mb-3 flex w-full items-end justify-between gap-2 p-0">
            <span className={fieldLabel}>{`Hora · ${dayText}`}</span>
            <span aria-hidden="true" className={requiredTag}>
              Obligatorio
            </span>
          </legend>
          <p className={fieldHint}>{isAdmin ? ABOUT_COACH : ABOUT_GROUPS}</p>
          <div className={optionList}>
            {hours.map((option) => (
              <OptionRow
                key={option.startsAt}
                name={`${id}-hour`}
                value={option.startsAt}
                label={`${option.startsAt} a ${end(option.startsAt)}`}
                details={details(option)}
                checked={hour?.startsAt === option.startsAt}
                disabled={!canPick(option, isAdmin)}
                onChoose={(startsAt) => change({ date, startsAt })}
              />
            ))}
          </div>
          {error ? (
            <p id={`${id}-error`} role="alert" className={fieldError}>
              {error}
            </p>
          ) : null}
          <p aria-live="polite" className={fieldHint}>
            {hour
              ? `${dayText} · ${hour.startsAt} a ${end(hour.startsAt)}`
              : `${dayText}: ${freeLabel(freeHours({ date, hours }))}`}
          </p>
        </fieldset>
        </div>
      </section>
      <div role="status" className="empty:hidden">
        {overLimit ? (
          <p className={cn(warningNote, "m-0")}>
            {`A esa hora ya hay ${count(hour.booked ?? calendar.maxPerHour, "personalizada", "personalizadas")} y el máximo es ${calendar.maxPerHour}. Como administrador puedes agendarla igual.`}
          </p>
        ) : null}
      </div>
      <FormActions>
        <BusyButton pending={pending}>{submitLabel}</BusyButton>
        <Link href={cancelHref} className={cn(secondaryButton, "w-full md:w-auto")}>
          Cancelar
        </Link>
      </FormActions>
    </form>
  );
}
