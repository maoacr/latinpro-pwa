"use client";

import { cn } from "cn";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { toast } from "sonner";

import { Checkbox } from "@/components/ui/checkbox";
import { athleteProfilePath } from "@/lib/athletes/filters";
import type { DisciplineOption } from "@/lib/athletes/list";
import {
  type DetailsFormValues,
  type EnrollmentChangeValues,
  type EnrollmentFormValues,
  type ProfileActionResult,
  parseDetailsForm,
  parseEnrollmentChange,
  parseEnrollmentForm,
} from "@/lib/athletes/profile-schema";
import { LEVELS, MODALITIES, MODALITY_LABEL, type Modality } from "@/lib/athletes/schema";

import { BusyButton, ErrorSummary, Field, SelectControl, ServerAlert } from "./form-parts";
import { fieldControl, fieldLabel, note, secondaryButton, sectionCard } from "./styles";
import { useProfileForm } from "./use-profile-form";

/*
 * Editable parts of the admin athlete profile (S8):
 * - "Datos personales": names and "Es adulta" (username and document stay read-only);
 * - "Agregar modalidad" on "Plan y nivel" (one enrollment per discipline + modality);
 * - "Cambiar nivel" ("Admin · … · deportista cambiar nivel") with the designed
 *   "Aplica desde" date (past or future, S10): the change is recorded in the level
 *   history and is current from that date. It cannot be earlier than the athlete's
 *   registration date (S11).
 */

export const DETAILS_SAVED = "Datos guardados";
export const ENROLLMENT_ADDED = "Modalidad agregada";
export const ENROLLMENT_CHANGED = "Cambio guardado";
export const LEVEL_NOTE = "El cambio se registra en el historial de la deportista.";

const readOnlyControl =
  "h-13 w-full rounded-lg border border-dashed border-primary-foreground/18 bg-primary-foreground/3 px-4 text-base font-medium text-[color-mix(in_srgb,var(--foreground)_67%,var(--muted-foreground))]";

const DETAILS_FIELDS = [
  ["firstName", "Primer nombre"],
  ["secondName", "Segundo nombre"],
  ["firstSurname", "Primer apellido"],
  ["secondSurname", "Segundo apellido"],
] as const;

export function DetailsForm({
  initial,
  action,
}: {
  initial: DetailsFormValues;
  action: (values: DetailsFormValues) => Promise<ProfileActionResult>;
}) {
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const form = useProfileForm<DetailsFormValues>({
    baseId: useId(),
    fields: DETAILS_FIELDS,
    parse: parseDetailsForm,
    action,
    onSaved: () => {
      toast.success(DETAILS_SAVED);
      router.refresh();
    },
  });

  function update<K extends keyof DetailsFormValues>(field: K, value: DetailsFormValues[K]) {
    setValues((current) => ({ ...current, [field]: value }));
    form.clearError(field);
  }

  return (
    <section className={sectionCard} aria-labelledby={`${form.baseId}-title`}>
      <h3 id={`${form.baseId}-title`} className="m-0 mb-6 text-lg leading-[normal] font-bold">
        Datos personales
      </h3>
      <form
        noValidate
        aria-label="Datos personales"
        onSubmit={(event) => {
          event.preventDefault();
          void form.submit(values);
        }}
        className="flex flex-col gap-6"
      >
        <ServerAlert message={form.serverError} />
        <ErrorSummary id={`${form.baseId}-summary`} items={form.summary} version={form.version} />
        <div className="grid gap-4 md:grid-cols-2">
          {DETAILS_FIELDS.map(([field, label]) => {
            const required = field === "firstName" || field === "firstSurname";
            return (
              <Field key={field} id={form.idOf(field)} label={label} required={required} error={form.errors[field]}>
                <input
                  id={form.idOf(field)}
                  type="text"
                  autoComplete="off"
                  value={values[field]}
                  onChange={(event) => update(field, event.target.value)}
                  aria-required={required || undefined}
                  aria-invalid={form.invalid(field)}
                  aria-describedby={form.describedBy(field)}
                  className={fieldControl}
                />
              </Field>
            );
          })}
          <div className="flex items-center gap-3">
            <Checkbox
              id={form.idOf("isAdult")}
              checked={values.isAdult}
              onCheckedChange={(checked) => update("isAdult", checked === true)}
            />
            <label htmlFor={form.idOf("isAdult")} className={cn(fieldLabel, "cursor-pointer")}>
              Es adulta
            </label>
          </div>
        </div>
        <div className="flex">
          <BusyButton pending={form.pending}>Guardar cambios</BusyButton>
        </div>
      </form>
    </section>
  );
}

const ENROLLMENT_FIELDS = [
  ["disciplineId", "Disciplina"],
  ["modality", "Modalidad"],
  ["level", "Nivel"],
] as const;

function LevelSelect({
  id,
  value,
  onChange,
  invalid,
  describedBy,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  describedBy?: string;
}) {
  return (
    <SelectControl
      id={id}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      aria-required="true"
      aria-invalid={invalid}
      aria-describedby={describedBy}
    >
      <option value="">Elige el nivel</option>
      {LEVELS.map((level) => (
        <option key={level} value={String(level)}>
          {`Nivel ${level}`}
        </option>
      ))}
    </SelectControl>
  );
}

export function AddEnrollmentForm({
  disciplines,
  action,
}: {
  disciplines: DisciplineOption[];
  action: (values: EnrollmentFormValues) => Promise<ProfileActionResult>;
}) {
  const router = useRouter();
  const initial: EnrollmentFormValues = {
    disciplineId: disciplines.length === 1 ? disciplines[0].id : "",
    modality: "",
    level: "",
  };
  const [values, setValues] = useState(initial);
  const form = useProfileForm<EnrollmentFormValues>({
    baseId: useId(),
    fields: ENROLLMENT_FIELDS,
    parse: parseEnrollmentForm,
    action,
    duplicateField: "modality",
    onSaved: () => {
      toast.success(ENROLLMENT_ADDED);
      setValues(initial);
      router.refresh();
    },
  });

  function update(field: keyof EnrollmentFormValues, value: string) {
    setValues((current) => {
      const next = { ...current, [field]: value };
      if (field === "modality" && value !== "competitive") next.level = "";
      return next;
    });
    form.clearError(field);
  }

  return (
    <section className={sectionCard} aria-labelledby={`${form.baseId}-title`}>
      <h3 id={`${form.baseId}-title`} className="m-0 mb-6 text-lg leading-[normal] font-bold">
        Agregar modalidad
      </h3>
      <form
        noValidate
        aria-label="Agregar modalidad"
        onSubmit={(event) => {
          event.preventDefault();
          void form.submit(values);
        }}
        className="flex flex-col gap-6"
      >
        <ServerAlert message={form.serverError} />
        <ErrorSummary id={`${form.baseId}-summary`} items={form.summary} version={form.version} />
        <div className="grid gap-4 md:grid-cols-2">
          <Field id={form.idOf("disciplineId")} label="Disciplina" required error={form.errors.disciplineId}>
            <SelectControl
              id={form.idOf("disciplineId")}
              value={values.disciplineId}
              onChange={(event) => update("disciplineId", event.target.value)}
              aria-required="true"
              aria-invalid={form.invalid("disciplineId")}
              aria-describedby={form.describedBy("disciplineId")}
            >
              <option value="">Elige la disciplina</option>
              {disciplines.map((discipline) => (
                <option key={discipline.id} value={discipline.id}>
                  {discipline.name}
                </option>
              ))}
            </SelectControl>
          </Field>
          <Field id={form.idOf("modality")} label="Modalidad" required error={form.errors.modality}>
            <SelectControl
              id={form.idOf("modality")}
              value={values.modality}
              onChange={(event) => update("modality", event.target.value)}
              aria-required="true"
              aria-invalid={form.invalid("modality")}
              aria-describedby={form.describedBy("modality")}
            >
              <option value="">Elige la modalidad</option>
              {MODALITIES.map((modality) => (
                <option key={modality} value={modality}>
                  {MODALITY_LABEL[modality]}
                </option>
              ))}
            </SelectControl>
          </Field>
          {values.modality === "competitive" ? (
            <Field id={form.idOf("level")} label="Nivel" required error={form.errors.level}>
              <LevelSelect
                id={form.idOf("level")}
                value={values.level}
                onChange={(value) => update("level", value)}
                invalid={form.invalid("level")}
                describedBy={form.describedBy("level")}
              />
            </Field>
          ) : null}
        </div>
        <div className="flex">
          <BusyButton pending={form.pending}>Agregar modalidad</BusyButton>
        </div>
      </form>
    </section>
  );
}

const CHANGE_FIELDS = [
  ["level", "Nuevo nivel"],
  ["modality", "Modalidad"],
  ["effectiveFrom", "Aplica desde"],
] as const;

export function ChangeEnrollmentForm({
  athleteId,
  current,
  registeredOn,
  action,
}: {
  athleteId: string;
  current: { modality: Modality; level: number | null };
  /** Registration date (YYYY-MM-DD): "Aplica desde" is never earlier (S11). */
  registeredOn?: string;
  action: (values: EnrollmentChangeValues) => Promise<ProfileActionResult>;
}) {
  const router = useRouter();
  const profilePath = athleteProfilePath(athleteId, "plan");
  const [values, setValues] = useState<EnrollmentChangeValues>({
    modality: current.modality,
    level: current.level === null ? "" : String(current.level),
    effectiveFrom: "",
  });
  const form = useProfileForm<EnrollmentChangeValues>({
    baseId: useId(),
    fields: CHANGE_FIELDS,
    parse: (input) => parseEnrollmentChange(input, registeredOn),
    action,
    duplicateField: "modality",
    onSaved: () => {
      toast.success(ENROLLMENT_CHANGED);
      router.push(profilePath);
    },
  });

  function update(field: keyof EnrollmentChangeValues, value: string) {
    setValues((existing) => {
      const next = { ...existing, [field]: value };
      if (field === "modality" && value !== "competitive") next.level = "";
      return next;
    });
    form.clearError(field);
  }

  const currentLabel = current.level === null ? MODALITY_LABEL[current.modality] : `Nivel ${current.level}`;

  return (
    <form
      noValidate
      aria-label="Cambiar nivel"
      onSubmit={(event) => {
        event.preventDefault();
        void form.submit(values);
      }}
      className="flex flex-col gap-6"
    >
      <ServerAlert message={form.serverError} />
      <ErrorSummary id={`${form.baseId}-summary`} items={form.summary} version={form.version} />
      <section className={sectionCard} aria-label="Nivel y modalidad">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={`${form.baseId}-current`} className={fieldLabel}>
                Nivel actual
              </label>
              <span className="text-xs leading-[normal] font-medium text-muted-foreground">
                Cargado por el club
              </span>
            </div>
            <input
              id={`${form.baseId}-current`}
              readOnly
              value={currentLabel}
              className={cn(readOnlyControl, "outline-none")}
            />
          </div>
          {values.modality === "competitive" ? (
            <Field id={form.idOf("level")} label="Nuevo nivel" required error={form.errors.level}>
              <LevelSelect
                id={form.idOf("level")}
                value={values.level}
                onChange={(value) => update("level", value)}
                invalid={form.invalid("level")}
                describedBy={form.describedBy("level")}
              />
            </Field>
          ) : null}
          <Field id={form.idOf("modality")} label="Modalidad" required error={form.errors.modality}>
            <SelectControl
              id={form.idOf("modality")}
              value={values.modality}
              onChange={(event) => update("modality", event.target.value)}
              aria-required="true"
              aria-invalid={form.invalid("modality")}
              aria-describedby={form.describedBy("modality")}
            >
              {MODALITIES.map((modality) => (
                <option key={modality} value={modality}>
                  {MODALITY_LABEL[modality]}
                </option>
              ))}
            </SelectControl>
          </Field>
          <Field id={form.idOf("effectiveFrom")} label="Aplica desde" required error={form.errors.effectiveFrom}>
            <input
              id={form.idOf("effectiveFrom")}
              type="date"
              min={registeredOn}
              value={values.effectiveFrom}
              onChange={(event) => update("effectiveFrom", event.target.value)}
              aria-required="true"
              aria-invalid={form.invalid("effectiveFrom")}
              aria-describedby={form.describedBy("effectiveFrom")}
              className={fieldControl}
            />
          </Field>
        </div>
      </section>

      <div role="note" className={note}>
        {LEVEL_NOTE}
      </div>

      <div className="mt-6 flex flex-col gap-4 md:flex-row">
        <BusyButton pending={form.pending}>Guardar cambio</BusyButton>
        <Link href={profilePath} className={cn(secondaryButton, "w-full md:w-auto")}>
          Cancelar
        </Link>
      </div>
    </form>
  );
}
