"use client";

import { cn } from "cn";
import { useEffect, useRef } from "react";

import { FieldGrid } from "@/components/forms/field";
import { fieldHint } from "@/components/forms/styles";
import { SwitchField } from "@/components/forms/switch-field";
import { EMPTY_INJURY, type InjuryValues, MAX_INJURIES } from "@/lib/health/injuries";
import { BLOOD_TYPES, type HealthValues, bogotaToday } from "@/lib/onboarding/schema";

import { type FieldsProps, SelectField, TextField } from "./data-fields";
import { InjuryFields, injuryPath } from "./injury-fields";
import { fieldGroup, fieldGroupTitle, linkButton, secondaryButton } from "./styles";

/*
 * "Salud" (ADR-0022), the same in the first login and in "Mi cuenta". All of it is optional. The
 * artboard has one text for "Condiciones o lesiones"; the owner asked for a switch that opens
 * the name and the date of each injury (L104), and the conditions have a switch of their own. A
 * switch that is off is never read as a "no": nobody may have touched it.
 */

export const HEALTH_NOTE =
  "Son datos sensibles. Es opcional. Solo lo ven la administración y tus entrenadoras.";
export const INJURIES_QUESTION = "¿Tienes o tuviste alguna lesión?";
export const INJURIES_HINT = "Por ejemplo, un esguince o una fractura, aunque ya estés bien.";
export const INJURY_DATE_HINT = "Así tu entrenadora sabe hace cuánto fue. Si no recuerdas el mes, elige «No lo recuerdo».";
export const ADD_INJURY = "Agregar otra lesión";
export const CONDITIONS_QUESTION = "¿Tienes alguna condición médica?";
export const CONDITIONS_HINT = "Por ejemplo, asma, diabetes o epilepsia.";
export const LOST_INJURIES = "Las lesiones que habías escrito se borran al guardar.";
export const LOST_CONDITIONS = "La condición que habías escrito se borra al guardar.";

export const EARLIER_TITLE = "Lo que escribiste antes";
export const EARLIER_TEXT =
  "Antes, las condiciones y las lesiones iban en un solo texto. Dinos qué es, para pasarlo a su pregunta. Mientras tanto, tus entrenadoras lo siguen viendo así.";
export const EARLIER_IS_INJURY = "Es una lesión";
export const EARLIER_IS_CONDITION = "Es una condición médica";
export const EARLIER_REMOVE = "Quitar el texto";

/** Said when a switch is turned off over something written. */
function LostNote({ shows, children }: { shows: boolean; children: string }) {
  return (
    <p role="status" className={cn(fieldHint, "text-award", !shows && "sr-only")}>
      {shows ? children : null}
    </p>
  );
}

export function HealthStepFields({
  birthDate,
  ...form
}: FieldsProps<HealthValues> & {
  /** No injury is earlier. */
  birthDate: string | null;
}) {
  const { values, errors, idOf, onChange } = form;
  const { injuries, hasInjuries, hasConditions, medicalConditions, earlierText } = values;
  const today = bogotaToday();

  // Where the focus goes when the button she pressed is not there any more.
  const nextFocus = useRef<string | null>(null);
  useEffect(() => {
    if (nextFocus.current) document.getElementById(nextFocus.current)?.focus();
    nextFocus.current = null;
  });
  const focus = (field: string) => {
    nextFocus.current = idOf(field);
  };

  function switchInjuries(on: boolean) {
    onChange("hasInjuries", on);
    if (on && !injuries.length) onChange("injuries", [EMPTY_INJURY]);
  }

  function addInjury(injury: InjuryValues) {
    const written = injuries.filter(({ name, month, year }) => name.trim() || month || year);
    onChange("hasInjuries", true);
    onChange("injuries", [...written, injury]);
    focus(injuryPath(written.length, "name"));
  }

  function sortAsInjury() {
    addInjury({ ...EMPTY_INJURY, name: earlierText });
    onChange("earlierText", "");
  }

  function sortAsCondition() {
    onChange("hasConditions", true);
    onChange("medicalConditions", [medicalConditions.trim(), earlierText].filter(Boolean).join(". "));
    onChange("earlierText", "");
    focus("medicalConditions");
  }

  return (
    <>
      <FieldGrid>
        <TextField name="eps" form={form} label="EPS" placeholder="Escribe la EPS" />
        <SelectField name="bloodType" form={form} label="Tipo de sangre" options={BLOOD_TYPES} />
        <TextField name="allergies" form={form} label="Alergias" placeholder="Escribe alergias si las hay" />
        <TextField name="medications" form={form} label="Medicamentos" placeholder="Escribe medicamentos actuales" />
      </FieldGrid>

      {earlierText ? (
        <section
          aria-labelledby={idOf("earlierText")}
          className="flex flex-col gap-stack rounded-inner border border-award/40 bg-award/14 p-3"
        >
          <div className="flex flex-col gap-2">
            <p id={idOf("earlierText")} className={cn(fieldGroupTitle, "m-0")}>
              {EARLIER_TITLE}
            </p>
            <p className="m-0 type-body leading-normal font-medium break-words whitespace-pre-line">«{earlierText}»</p>
            <p className={fieldHint}>{EARLIER_TEXT}</p>
          </div>
          <div className="grid grid-cols-1 gap-stack md:grid-cols-2">
            <button type="button" onClick={sortAsInjury} className={secondaryButton}>
              {EARLIER_IS_INJURY}
            </button>
            <button type="button" onClick={sortAsCondition} className={secondaryButton}>
              {EARLIER_IS_CONDITION}
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              onChange("earlierText", "");
              focus("hasInjuries");
            }}
            className={cn(linkButton, "min-h-6 w-fit")}
          >
            {EARLIER_REMOVE}
          </button>
        </section>
      ) : null}

      <fieldset className={cn(fieldGroup, "flex flex-col")}>
        <legend className={fieldGroupTitle}>Lesiones</legend>
        <div className="flex flex-col gap-stack">
          <SwitchField
            id={idOf("hasInjuries")}
            label={INJURIES_QUESTION}
            hint={INJURIES_HINT}
            error={errors.hasInjuries}
            checked={hasInjuries}
            onChange={switchInjuries}
          />
          <LostNote shows={!hasInjuries && injuries.some(({ name }) => name.trim())}>{LOST_INJURIES}</LostNote>
          {hasInjuries ? (
            <>
              <p className={fieldHint}>{INJURY_DATE_HINT}</p>
              {injuries.map((injury, index) => (
                <InjuryFields
                  key={index}
                  index={index}
                  injury={injury}
                  today={today}
                  birthDate={birthDate}
                  errors={errors}
                  idOf={idOf}
                  onChange={(next, field) => onChange("injuries", injuries.map((item, at) => (at === index ? next : item)), injuryPath(index, field))}
                  onRemove={
                    injuries.length > 1
                      ? () => {
                          onChange("injuries", injuries.filter((_, at) => at !== index));
                          focus(injuryPath(Math.max(index - 1, 0), "name"));
                        }
                      : undefined
                  }
                />
              ))}
              {injuries.length < MAX_INJURIES ? (
                <button type="button" onClick={() => addInjury(EMPTY_INJURY)} className={cn(secondaryButton, "w-full")}>
                  {ADD_INJURY}
                </button>
              ) : null}
            </>
          ) : null}
        </div>
      </fieldset>

      <fieldset className={cn(fieldGroup, "flex flex-col")}>
        <legend className={fieldGroupTitle}>Condiciones médicas</legend>
        <div className="flex flex-col gap-stack">
          <SwitchField
            id={idOf("hasConditions")}
            label={CONDITIONS_QUESTION}
            hint={CONDITIONS_HINT}
            error={errors.hasConditions}
            checked={hasConditions}
            onChange={(on) => onChange("hasConditions", on)}
          />
          <LostNote shows={!hasConditions && medicalConditions.trim() !== ""}>{LOST_CONDITIONS}</LostNote>
          {hasConditions ? (
            <FieldGrid>
              <TextField name="medicalConditions" form={form} label="¿Cuál o cuáles?" required placeholder="Ej.: asma" />
            </FieldGrid>
          ) : null}
        </div>
      </fieldset>
    </>
  );
}
