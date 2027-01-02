"use client";

import { cn } from "cn";
import { useId, useState } from "react";

import { BusyButton } from "@/components/admin/athletes/form-parts";
import { rowMeta, secondaryButton, sectionCard } from "@/components/admin/athletes/styles";
import { ErrorText } from "@/components/admin/payments/action-sheet";
import { type ClassCoach, coachWarning } from "@/lib/personalized/calendar";
import type { AssignCoachAction, PersonalizedClass } from "@/lib/personalized/classes";

import { OptionRow } from "./option-row";
import { optionList } from "./styles";
import { useClassChange } from "./use-class-change";

/*
 * Who gives a class (ADR-0038, L109). The academy decides, so the admin reads what each coach has at
 * that hour and only another personalized class stops the choice: the same coach cannot give two.
 */

export const FREE_COACH = "Libre a esa hora";
export const COACH_REQUIRED = "Elige el entrenador.";
export const NO_COACHES = "No hay entrenadores activos.";

export function AssignCoach({
  item,
  coaches,
  action,
}: {
  item: PersonalizedClass;
  /** The free ones first. */
  coaches: readonly ClassCoach[];
  action: AssignCoachAction;
}) {
  const id = useId();
  const [chosen, setChosen] = useState({ was: item.coachId, id: item.coachId });
  // When somebody else assigned her meanwhile, the choice starts again from who has the class.
  const choice = chosen.was === item.coachId ? chosen.id : item.coachId;
  const { pending, error, setError, send } = useClassChange({ success: "Entrenador asignado", noticeHours: 0 });
  const hasCoach = item.coachId !== null;

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (choice === null || choice === item.coachId) {
      setError(hasCoach ? "Elige otro entrenador para cambiarlo." : COACH_REQUIRED);
      document.getElementById(id)?.querySelector<HTMLInputElement>("input:enabled")?.focus();
      return;
    }
    void send(() => action(choice, item.coachId), hasCoach ? "Entrenador cambiado" : undefined);
  }

  return (
    <form noValidate onSubmit={handleSubmit} className={cn(sectionCard, "flex flex-col gap-4")} aria-labelledby={`${id}-title`}>
      <div className="flex flex-col gap-1">
        <h2 id={`${id}-title`} className="m-0 text-lg leading-[1.3] font-bold">
          {hasCoach ? "Cambiar entrenador" : "Asignar entrenador"}
        </h2>
        <p className={rowMeta}>La deportista y el entrenador reciben un aviso.</p>
      </div>
      {coaches.length ? (
        <fieldset
          id={id}
          className={cn(optionList, "min-w-0 border-0")}
          aria-labelledby={`${id}-title`}
          aria-describedby={error ? `${id}-error` : undefined}
        >
          {coaches.map((coach) => (
            <OptionRow
              key={coach.id}
              name={`${id}-coach`}
              value={coach.id}
              label={coach.name}
              details={[coach.id === item.coachId ? "Tiene esta clase" : null, coachWarning(coach) ?? FREE_COACH].filter((text) => text !== null)}
              checked={choice === coach.id}
              disabled={coach.busy}
              onChoose={(value) => {
                setChosen({ was: item.coachId, id: value });
                setError(null);
              }}
            />
          ))}
        </fieldset>
      ) : (
        <p className={rowMeta}>{NO_COACHES}</p>
      )}
      <ErrorText id={`${id}-error`} text={error} />
      <div className="flex flex-col gap-4 md:flex-row">
        {coaches.length ? <BusyButton pending={pending}>{hasCoach ? "Guardar cambio" : "Asignar entrenador"}</BusyButton> : null}
        {hasCoach ? (
          <button
            type="button"
            disabled={pending}
            className={cn(secondaryButton, "w-full md:w-auto")}
            onClick={() => void send(() => action(null, item.coachId), "La clase quedó sin entrenador")}
          >
            Dejar sin entrenador
          </button>
        ) : null}
      </div>
    </form>
  );
}
