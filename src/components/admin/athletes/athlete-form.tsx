"use client";

import { cn } from "cn";
import { ChevronDownIcon, Loader2Icon } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

import { Checkbox } from "@/components/ui/checkbox";
import { Toaster } from "@/components/ui/sonner";
import { ATHLETES_PATH } from "@/lib/athletes/filters";
import type { DisciplineOption } from "@/lib/athletes/list";
import {
  ATHLETE_MESSAGES,
  type AthleteField,
  type AthleteFieldErrors,
  type AthleteFormValues,
  type CreateAthleteAction,
  type CreateAthleteResult,
  DOC_TYPES,
  DOC_TYPE_LABEL,
  LEVELS,
  MODALITIES,
  MODALITY_LABEL,
  athleteFieldErrors,
  parseAthleteForm,
} from "@/lib/athletes/schema";
import { generateUsername } from "@/lib/auth/username";

import { CredentialsCard } from "./credentials-card";
import {
  fieldControl,
  fieldError,
  fieldLabel,
  loadErrorCard,
  loadErrorTitle,
  note,
  optionalTag,
  pageSubtitle,
  pageTitle,
  primaryButton,
  requiredTag,
  secondaryButton,
  sectionCard,
} from "./styles";

/*
 * "Admin · movil|tablet|escritorio · deportista crear" with the ADR overrides (S7):
 * no email fields; second surname optional; document type CC | TI; "Es adulta"
 * (default no, ADR-0021); enrollment = discipline (active only), modality and level
 * (required for competitive, ADR-0009) styled like the designed fields. Date of birth
 * and the guardian's contact data are not asked here (ADR-0021, ADR-0022).
 *
 * Errors show under each field (design rule) and, on submit, in a summary at the top
 * that links to every field. On success the designed credentials card is shown once.
 */

export const FORM_SUBTITLE =
  "Solo son obligatorios el primer nombre, el primer apellido y el documento.";
export const USERNAME_NOTE =
  "El sistema genera el usuario y la contraseña de acceso. Si el usuario ya existe, se agregan más letras del segundo apellido o un número.";
export const SUMMARY_TITLE = "Revisa los campos marcados:";
export const SERVER_ERROR = "No pudimos crear la deportista. Inténtalo de nuevo.";
export const FORBIDDEN_ERROR = "No tienes permiso para crear deportistas.";

const INITIAL: AthleteFormValues = {
  firstName: "",
  secondName: "",
  firstSurname: "",
  secondSurname: "",
  docType: "TI",
  docNumber: "",
  isAdult: false,
  disciplineId: "",
  modality: "",
  level: "",
};

const FIELD_ORDER: AthleteField[] = [
  "firstName",
  "secondName",
  "firstSurname",
  "secondSurname",
  "docType",
  "docNumber",
  "disciplineId",
  "modality",
  "level",
];

const FIELD_LABEL: Partial<Record<AthleteField, string>> = {
  firstName: "Primer nombre",
  secondName: "Segundo nombre",
  firstSurname: "Primer apellido",
  secondSurname: "Segundo apellido",
  docType: "Tipo de documento",
  docNumber: "Número de documento",
  disciplineId: "Disciplina",
  modality: "Modalidad",
  level: "Nivel",
};

function Field({
  id,
  label,
  required,
  error,
  children,
}: {
  id: string;
  label: string;
  required: boolean;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className={fieldLabel}>
          {label}
        </label>
        <span aria-hidden="true" className={required ? requiredTag : optionalTag}>
          {required ? "Obligatorio" : "Opcional"}
        </span>
      </div>
      {children}
      {error ? (
        <p id={`${id}-error`} className={fieldError}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

function SelectControl(props: React.ComponentProps<"select">) {
  return (
    <span className="relative block">
      <select {...props} className={cn(fieldControl, "appearance-none pr-10")} />
      <ChevronDownIcon
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted-foreground"
      />
    </span>
  );
}

export function AthleteForm({
  disciplines,
  action,
}: {
  disciplines: DisciplineOption[];
  action: CreateAthleteAction;
}) {
  const [values, setValues] = useState<AthleteFormValues>(INITIAL);
  const [errors, setErrors] = useState<AthleteFieldErrors>({});
  const [showSummary, setShowSummary] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [created, setCreated] = useState<string | null>(null);
  const [preview, setPreview] = useState("");

  const summaryRef = useRef<HTMLDivElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const baseId = useId();
  const idOf = (field: AthleteField) => `${baseId}-${field}`;

  // Read-only "Usuario de acceso" preview: the first ADR-0006 candidate. The server
  // resolves collisions; the credentials card shows the final username.
  const { firstName, firstSurname, secondSurname } = values;
  useEffect(() => {
    let current = true;
    generateUsername({ firstName, firstSurname, secondSurname }, () => false).then(
      (username) => {
        if (current) setPreview(username);
      },
      () => {
        if (current) setPreview("");
      },
    );
    return () => {
      current = false;
    };
  }, [firstName, firstSurname, secondSurname]);

  useEffect(() => {
    if (showSummary) summaryRef.current?.focus();
  }, [showSummary, errors]);

  useEffect(() => {
    if (serverError) alertRef.current?.focus();
  }, [serverError]);

  function update<K extends keyof AthleteFormValues>(field: K, value: AthleteFormValues[K]) {
    setValues((current) => {
      const next = { ...current, [field]: value };
      if (field === "modality" && value !== "competitive") next.level = "";
      return next;
    });
    if (errors[field as AthleteField]) {
      setErrors((current) => ({ ...current, [field]: undefined }));
    }
  }

  function showErrors(fieldErrors: AthleteFieldErrors) {
    setErrors(fieldErrors);
    setShowSummary(true);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setServerError(null);

    const parsed = parseAthleteForm(values);
    if (!parsed.success) {
      showErrors(athleteFieldErrors(parsed.error));
      return;
    }
    setShowSummary(false);
    setErrors({});

    setPending(true);
    let result: CreateAthleteResult;
    try {
      result = await action(values);
    } catch {
      result = { status: "error" };
    }
    setPending(false);

    switch (result.status) {
      case "created":
        setCreated(result.username);
        return;
      case "invalid":
        showErrors(result.fieldErrors);
        return;
      case "duplicate":
        showErrors({ docNumber: ATHLETE_MESSAGES.duplicate });
        return;
      case "forbidden":
        setServerError(FORBIDDEN_ERROR);
        return;
      case "error":
        setServerError(SERVER_ERROR);
    }
  }

  if (created) {
    return (
      <>
        <CredentialsCard username={created} />
        <Toaster position="top-center" />
      </>
    );
  }

  const summary = FIELD_ORDER.filter((field) => errors[field]);
  const describedBy = (field: AthleteField) => (errors[field] ? `${idOf(field)}-error` : undefined);
  const invalid = (field: AthleteField) => (errors[field] ? true : undefined);
  const competitive = values.modality === "competitive";

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className={pageTitle}>Nueva deportista</h2>
        <p className={pageSubtitle}>{FORM_SUBTITLE}</p>
      </div>

      {serverError ? (
        <div ref={alertRef} role="alert" tabIndex={-1} className={cn(loadErrorCard, "outline-none")}>
          <p className={loadErrorTitle}>{serverError}</p>
        </div>
      ) : null}

      {showSummary && summary.length ? (
        <div
          ref={summaryRef}
          role="alert"
          tabIndex={-1}
          aria-labelledby={`${baseId}-summary`}
          className={cn(loadErrorCard, "outline-none")}
        >
          <p id={`${baseId}-summary`} className={loadErrorTitle}>
            {SUMMARY_TITLE}
          </p>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {summary.map((field) => (
              <li key={field}>
                <a
                  href={`#${idOf(field)}`}
                  className="text-sm leading-[1.5] font-medium text-foreground underline underline-offset-3"
                >
                  {FIELD_LABEL[field]}: {errors[field]}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <form noValidate onSubmit={handleSubmit} aria-label="Nueva deportista" className="flex flex-col gap-6">
        <section className={sectionCard}>
          <div className="grid gap-4 md:grid-cols-2">
            <Field id={idOf("firstName")} label="Primer nombre" required error={errors.firstName}>
              <input
                id={idOf("firstName")}
                type="text"
                autoComplete="off"
                placeholder="Escribe el primer nombre"
                value={values.firstName}
                onChange={(event) => update("firstName", event.target.value)}
                aria-required="true"
                aria-invalid={invalid("firstName")}
                aria-describedby={describedBy("firstName")}
                className={fieldControl}
              />
            </Field>
            <Field id={idOf("secondName")} label="Segundo nombre" required={false} error={errors.secondName}>
              <input
                id={idOf("secondName")}
                type="text"
                autoComplete="off"
                placeholder="Escribe el segundo nombre"
                value={values.secondName}
                onChange={(event) => update("secondName", event.target.value)}
                aria-invalid={invalid("secondName")}
                aria-describedby={describedBy("secondName")}
                className={fieldControl}
              />
            </Field>
            <Field id={idOf("firstSurname")} label="Primer apellido" required error={errors.firstSurname}>
              <input
                id={idOf("firstSurname")}
                type="text"
                autoComplete="off"
                placeholder="Escribe el primer apellido"
                value={values.firstSurname}
                onChange={(event) => update("firstSurname", event.target.value)}
                aria-required="true"
                aria-invalid={invalid("firstSurname")}
                aria-describedby={describedBy("firstSurname")}
                className={fieldControl}
              />
            </Field>
            <Field
              id={idOf("secondSurname")}
              label="Segundo apellido"
              required={false}
              error={errors.secondSurname}
            >
              <input
                id={idOf("secondSurname")}
                type="text"
                autoComplete="off"
                placeholder="Escribe el segundo apellido"
                value={values.secondSurname}
                onChange={(event) => update("secondSurname", event.target.value)}
                aria-invalid={invalid("secondSurname")}
                aria-describedby={describedBy("secondSurname")}
                className={fieldControl}
              />
            </Field>
            <Field id={idOf("docType")} label="Tipo de documento" required error={errors.docType}>
              <SelectControl
                id={idOf("docType")}
                value={values.docType}
                onChange={(event) => update("docType", event.target.value)}
                aria-required="true"
                aria-invalid={invalid("docType")}
                aria-describedby={describedBy("docType")}
              >
                {DOC_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {DOC_TYPE_LABEL[type]}
                  </option>
                ))}
              </SelectControl>
            </Field>
            <Field id={idOf("docNumber")} label="Número de documento" required error={errors.docNumber}>
              <input
                id={idOf("docNumber")}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder="Escribe el número"
                value={values.docNumber}
                onChange={(event) => update("docNumber", event.target.value)}
                aria-required="true"
                aria-invalid={invalid("docNumber")}
                aria-describedby={describedBy("docNumber")}
                className={fieldControl}
              />
            </Field>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={`${baseId}-usuario`} className={fieldLabel}>
                  Usuario de acceso
                </label>
                <span className={optionalTag}>Generado automáticamente</span>
              </div>
              <input
                id={`${baseId}-usuario`}
                readOnly
                value={preview}
                className="h-13 w-full rounded-lg border border-dashed border-primary-foreground/18 bg-primary-foreground/3 px-4 text-base font-medium text-[color-mix(in_srgb,var(--foreground)_67%,var(--muted-foreground))] outline-none"
              />
            </div>
            <div className="flex items-center gap-3 md:pt-7.5">
              <Checkbox
                id={`${baseId}-adulta`}
                checked={values.isAdult}
                onCheckedChange={(checked) => update("isAdult", checked === true)}
              />
              <label htmlFor={`${baseId}-adulta`} className={cn(fieldLabel, "cursor-pointer")}>
                Es adulta
              </label>
            </div>

            <Field id={idOf("disciplineId")} label="Disciplina" required={false} error={errors.disciplineId}>
              <SelectControl
                id={idOf("disciplineId")}
                value={values.disciplineId}
                onChange={(event) => update("disciplineId", event.target.value)}
                aria-invalid={invalid("disciplineId")}
                aria-describedby={describedBy("disciplineId")}
              >
                <option value="">Elige la disciplina</option>
                {disciplines.map((discipline) => (
                  <option key={discipline.id} value={discipline.id}>
                    {discipline.name}
                  </option>
                ))}
              </SelectControl>
            </Field>
            <Field id={idOf("modality")} label="Modalidad" required={false} error={errors.modality}>
              <SelectControl
                id={idOf("modality")}
                value={values.modality}
                onChange={(event) => update("modality", event.target.value)}
                aria-invalid={invalid("modality")}
                aria-describedby={describedBy("modality")}
              >
                <option value="">Elige la modalidad</option>
                {MODALITIES.map((modality) => (
                  <option key={modality} value={modality}>
                    {MODALITY_LABEL[modality]}
                  </option>
                ))}
              </SelectControl>
            </Field>
            {competitive ? (
              <Field id={idOf("level")} label="Nivel" required error={errors.level}>
                <SelectControl
                  id={idOf("level")}
                  value={values.level}
                  onChange={(event) => update("level", event.target.value)}
                  aria-required="true"
                  aria-invalid={invalid("level")}
                  aria-describedby={describedBy("level")}
                >
                  <option value="">Elige el nivel</option>
                  {LEVELS.map((level) => (
                    <option key={level} value={String(level)}>
                      {`Nivel ${level}`}
                    </option>
                  ))}
                </SelectControl>
              </Field>
            ) : null}
          </div>
        </section>

        <div role="note" className={note}>
          {USERNAME_NOTE}
        </div>

        <div className="mt-6 flex flex-col gap-4 md:flex-row">
          <button
            type="submit"
            disabled={pending}
            aria-busy={pending || undefined}
            className={cn(primaryButton, "w-full md:w-auto")}
          >
            {pending ? (
              <Loader2Icon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
            ) : null}
            Crear deportista
          </button>
          <Link href={ATHLETES_PATH} className={cn(secondaryButton, "w-full md:w-auto")}>
            Cancelar
          </Link>
        </div>
      </form>
    </div>
  );
}
