"use client";

import { cn } from "cn";
import { Loader2Icon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { ADDRESS_LABEL, AddressFields } from "@/components/forms/address-fields";
import { DateControl, Field, FieldGrid, SelectControl, controlA11y } from "@/components/forms/field";
import { NameFields, nameFieldLabels } from "@/components/forms/name-fields";
import {
  BLOOD_TYPES,
  type CompleteResult,
  type DataStep,
  type DocType,
  EMERGENCY_NAME,
  GUARDIAN_NAME,
  RELATIONSHIPS,
  SECOND_GUARDIAN_NAME,
  STEP_LABEL,
  type StepId,
  type StepResult,
  type StepValues,
  parseStep,
  stepsFor,
} from "@/lib/onboarding/schema";

import { ErrorSummary, ServerAlert } from "./fields";
import {
  card,
  fieldControl,
  fieldGroup,
  fieldGroupTitle,
  linkButton,
  note,
  pageLead,
  pageTitle,
  primaryButton,
  readOnlyControl,
  secondaryButton,
  stepLabel,
} from "./styles";

/*
 * "Primer ingreso · … · datos identidad | datos contacto | acudiente | emergencia |
 * salud | datos resumen" with the ADR overrides (S9; ADR-0021, ADR-0022, ADR-0036):
 * no email field; the date of birth is entered by the athlete; names and address go by
 * parts (L71); address, neighborhood and city are required; the guardian step only for minors; health optional with the
 * sensitive-data note; the counter covers only these steps (no discipline, plan or
 * install steps). Every step is saved on "Continuar"/"Siguiente" so the progress is
 * kept; errors show inline and in a summary; server failures in an alert.
 */

export const DATA_SERVER_ERROR = "No pudimos guardar tus datos. Inténtalo de nuevo.";
export const INCOMPLETE_ERROR = "Completa las secciones pendientes antes de confirmar.";
export const HEALTH_NOTE =
  "Son datos sensibles. Es opcional. Solo lo ven la administración y tus entrenadoras.";

const DOC_TYPE_NAME: Record<DocType, string> = {
  CC: "Cédula de ciudadanía",
  TI: "Tarjeta de identidad",
};

type Profile = {
  firstName: string;
  secondName: string | null;
  firstSurname: string;
  secondSurname: string | null;
  docType: DocType;
  docNumber: string;
};

export type DataWizardProps = {
  isMinor: boolean;
  profile: Profile;
  initialValues: StepValues;
  initialComplete: Record<DataStep, boolean>;
  initialHealthAnswered: boolean;
  initialStep: StepId;
  saveAction: (step: DataStep, values: StepValues[DataStep]) => Promise<StepResult>;
  completeAction: () => Promise<CompleteResult>;
};

/** Names of the fields in the error summary, in the order they are shown. */
const FIELD_LABEL: Record<string, string> = {
  ...nameFieldLabels(GUARDIAN_NAME),
  birthDate: "Fecha de nacimiento",
  relationship: "Parentesco",
  phone: "Celular",
  ...ADDRESS_LABEL,
  neighborhood: "Barrio",
  city: "Ciudad",
  ...nameFieldLabels(SECOND_GUARDIAN_NAME, "del segundo acudiente"),
  secondRelationship: "Parentesco del segundo acudiente",
  secondPhone: "Celular del segundo acudiente",
  ...nameFieldLabels(EMERGENCY_NAME),
  emergencyPhone: "Celular",
  eps: "EPS",
  bloodType: "Tipo de sangre",
  allergies: "Alergias",
  conditions: "Condiciones o lesiones",
  medications: "Medicamentos",
};

const FIELD_ORDER = Object.keys(FIELD_LABEL);

const STEP_HEADING: Record<StepId, { title: string; lead?: string }> = {
  identidad: { title: "Tus datos", lead: "Empecemos por la identidad de la deportista." },
  contacto: { title: "Cómo contactarte", lead: "Usaremos estos datos para avisos de clases y pagos." },
  acudiente: { title: "Acudiente" },
  emergencia: { title: "Contacto de emergencia" },
  salud: { title: "Salud (opcional)" },
  resumen: { title: "Revisa tus datos", lead: "Confirma antes de enviar. Puedes editar cualquier sección." },
};

const NEXT_LABEL: Record<DataStep, string> = {
  identidad: "Continuar",
  contacto: "Continuar",
  acudiente: "Siguiente",
  emergencia: "Siguiente",
  salud: "Siguiente",
};

export function DataWizard({
  isMinor,
  profile,
  initialValues,
  initialComplete,
  initialHealthAnswered,
  initialStep,
  saveAction,
  completeAction,
}: DataWizardProps) {
  const steps = stepsFor(isMinor);
  const [step, setStep] = useState<StepId>(steps.includes(initialStep) ? initialStep : steps[0]);
  const [values, setValues] = useState<StepValues>(initialValues);
  const [complete, setComplete] = useState(initialComplete);
  const [healthAnswered, setHealthAnswered] = useState(initialHealthAnswered);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [showSummary, setShowSummary] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const baseId = useId();
  const idOf = (field: string) => `${baseId}-${field}`;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

  useEffect(() => {
    if (showSummary) summaryRef.current?.focus();
  }, [showSummary, errors]);

  useEffect(() => {
    if (serverError) alertRef.current?.focus();
  }, [serverError]);

  const index = steps.indexOf(step);

  function goTo(next: StepId) {
    setErrors({});
    setShowSummary(false);
    setServerError(null);
    setStep(next);
  }

  function update<S extends DataStep, K extends keyof StepValues[S]>(
    stepId: S,
    field: K,
    value: StepValues[S][K],
  ) {
    setValues((current) => ({ ...current, [stepId]: { ...current[stepId], [field]: value } }));
    const key = String(field);
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }));
  }

  function showErrors(fieldErrors: Record<string, string | undefined>) {
    setErrors(fieldErrors);
    setShowSummary(true);
  }

  async function saveCurrent(dataStep: DataStep) {
    setServerError(null);
    const parsed = parseStep(dataStep, values[dataStep]);
    if (!parsed.success) {
      showErrors(parsed.fieldErrors as Record<string, string>);
      return;
    }
    setPending(true);
    let result: StepResult;
    try {
      result = await saveAction(dataStep, values[dataStep]);
    } catch {
      result = { status: "error" };
    }
    setPending(false);
    if (result.status === "invalid") {
      showErrors(result.fieldErrors);
      return;
    }
    if (result.status === "error") {
      setServerError(DATA_SERVER_ERROR);
      return;
    }
    setComplete((current) => ({ ...current, [dataStep]: true }));
    if (dataStep === "salud") {
      const health = values.salud;
      setHealthAnswered(Object.values(health).some((value) => value.trim() !== ""));
    }
    goTo(steps[index + 1]);
  }

  async function confirm() {
    setServerError(null);
    const pendingSteps = steps.filter((id) => id !== "resumen" && !complete[id as DataStep]);
    if (pendingSteps.length) {
      setServerError(INCOMPLETE_ERROR);
      return;
    }
    setPending(true);
    let result: CompleteResult;
    try {
      result = await completeAction();
    } catch {
      result = { status: "error" };
    }
    setPending(false);
    setServerError(result.status === "incomplete" ? INCOMPLETE_ERROR : DATA_SERVER_ERROR);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (step === "resumen") await confirm();
    else await saveCurrent(step);
  }

  const summary = FIELD_ORDER.filter((field) => errors[field]).map((field) => ({
    href: `#${idOf(field)}`,
    text: `${FIELD_LABEL[field]}: ${errors[field]}`,
  }));

  /** Text input bound to a step field, with its label, tag and inline error. */
  function text<S extends DataStep>(
    stepId: S,
    field: keyof StepValues[S] & string,
    options: {
      label: string;
      required: boolean;
      placeholder: string;
      type?: string;
      inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
      autoComplete?: string;
    },
  ) {
    const error = errors[field];
    return (
      <Field id={idOf(field)} label={options.label} required={options.required} error={error}>
        <input
          {...controlA11y(idOf(field), { error, required: options.required })}
          type={options.type ?? "text"}
          inputMode={options.inputMode}
          autoComplete={options.autoComplete ?? "off"}
          placeholder={options.placeholder}
          value={values[stepId][field] as string}
          onChange={(event) => update(stepId, field, event.target.value as StepValues[S][typeof field])}
          className={fieldControl}
        />
      </Field>
    );
  }

  function clubField(id: string, label: string, value: string) {
    return (
      <Field id={idOf(id)} label={label} required={false} tag="Cargado por el club">
        <input id={idOf(id)} readOnly value={value} className={readOnlyControl} />
      </Field>
    );
  }

  function select(
    stepId: DataStep,
    field: string,
    options: { label: string; required: boolean; values: readonly string[]; value: string },
  ) {
    const error = errors[field];
    return (
      <Field id={idOf(field)} label={options.label} required={options.required} error={error}>
        <SelectControl
          {...controlA11y(idOf(field), { error, required: options.required })}
          value={options.value}
          onChange={(event) => update(stepId, field as never, event.target.value as never)}
        >
          <option value="">Elige una opción</option>
          {options.values.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </SelectControl>
      </Field>
    );
  }

  /** Names, relationship and phone: the same fields for the guardian and the second one. */
  function guardianFields(second: boolean) {
    const relationship = second ? "secondRelationship" : "relationship";
    const shared = {
      values: values.acudiente as Omit<StepValues["acudiente"], "hasSecond">,
      errors,
      idOf,
    };
    return (
      <FieldGrid>
        {second ? (
          <NameFields {...shared} keys={SECOND_GUARDIAN_NAME} onChange={(field, value) => update("acudiente", field, value)} />
        ) : (
          <NameFields {...shared} keys={GUARDIAN_NAME} onChange={(field, value) => update("acudiente", field, value)} />
        )}
        {select("acudiente", relationship, {
          label: "Parentesco",
          required: true,
          values: RELATIONSHIPS,
          value: values.acudiente[relationship],
        })}
        {text("acudiente", second ? "secondPhone" : "phone", { label: "Celular", required: true, ...phoneOptions })}
      </FieldGrid>
    );
  }

  const phoneOptions = { type: "tel", inputMode: "tel" as const, placeholder: "300 000 0000" };
  const heading = STEP_HEADING[step];

  return (
    <section aria-labelledby={`${baseId}-title`} className={cn(card, "flex flex-col gap-5")}>
      <div className="flex flex-col gap-3">
        <p className={stepLabel}>
          Paso {index + 1} de {steps.length} · {STEP_LABEL[step]}
        </p>
        <div aria-hidden="true" className="flex gap-1.5">
          {steps.map((id, i) => (
            <span
              key={id}
              className={cn("h-1 flex-1 rounded-full", i <= index ? "bg-accent" : "bg-primary-foreground/12")}
            />
          ))}
        </div>
      </div>

      <div>
        <h1 id={`${baseId}-title`} ref={headingRef} tabIndex={-1} className={cn(pageTitle, "outline-none")}>
          {heading.title}
        </h1>
        {heading.lead ? <p className={pageLead}>{heading.lead}</p> : null}
      </div>

      {serverError ? <ServerAlert ref={alertRef} message={serverError} /> : null}
      {showSummary && summary.length ? (
        <ErrorSummary ref={summaryRef} id={`${baseId}-summary`} items={summary} />
      ) : null}

      <form noValidate onSubmit={handleSubmit} aria-labelledby={`${baseId}-title`} className="flex flex-col gap-5">
        {step === "identidad" ? (
          <>
            <p className={note}>
              El club ya registró algunos datos de la deportista. Revísalos, completa los que faltan y
              avísanos si algo está mal.
            </p>
            <FieldGrid>
              {clubField("firstName", "Primer nombre", profile.firstName)}
              {profile.secondName
                ? clubField("secondName", "Segundo nombre", profile.secondName)
                : text("identidad", "secondName", {
                    label: "Segundo nombre",
                    required: false,
                    placeholder: "Escribe el segundo nombre",
                  })}
              {clubField("firstSurname", "Primer apellido", profile.firstSurname)}
              {profile.secondSurname
                ? clubField("secondSurname", "Segundo apellido", profile.secondSurname)
                : text("identidad", "secondSurname", {
                    label: "Segundo apellido",
                    required: false,
                    placeholder: "Escribe el segundo apellido",
                  })}
              {clubField("docType", "Tipo de documento", DOC_TYPE_NAME[profile.docType])}
              {clubField("docNumber", "N.º de documento", profile.docNumber)}
              <Field id={idOf("birthDate")} label="Fecha de nacimiento" required error={errors.birthDate}>
                <DateControl
                  {...controlA11y(idOf("birthDate"), { error: errors.birthDate, required: true })}
                  type="date"
                  autoComplete="bday"
                  value={values.identidad.birthDate}
                  onChange={(event) => update("identidad", "birthDate", event.target.value)}
                />
              </Field>
            </FieldGrid>
          </>
        ) : null}

        {step === "contacto" ? (
          <>
            <FieldGrid>
              {text("contacto", "phone", { label: "Celular", required: false, ...phoneOptions })}
            </FieldGrid>
            <fieldset className={fieldGroup}>
              <legend className={fieldGroupTitle}>Dirección</legend>
              <AddressFields
                values={values.contacto}
                errors={errors}
                idOf={idOf}
                onChange={(field, value) => update("contacto", field, value)}
              />
            </fieldset>
            <FieldGrid>
              {text("contacto", "neighborhood", {
                label: "Barrio",
                required: true,
                placeholder: "Escribe el barrio",
              })}
              {text("contacto", "city", {
                label: "Ciudad",
                required: true,
                placeholder: "Escribe la ciudad",
                autoComplete: "address-level2",
              })}
            </FieldGrid>
          </>
        ) : null}

        {step === "acudiente" ? (
          <>
            {guardianFields(false)}
            {values.acudiente.hasSecond ? (
              <fieldset className={fieldGroup}>
                <legend className={fieldGroupTitle}>Segundo acudiente</legend>
                {guardianFields(true)}
                <button
                  type="button"
                  onClick={() => update("acudiente", "hasSecond", false)}
                  className={cn(secondaryButton, "mt-4 w-full")}
                >
                  Quitar segundo acudiente
                </button>
              </fieldset>
            ) : (
              <button
                type="button"
                onClick={() => update("acudiente", "hasSecond", true)}
                className={cn(secondaryButton, "w-full")}
              >
                Agregar segundo acudiente
              </button>
            )}
            <p className={note}>
              Como es menor de edad, el acudiente debe aceptar los términos y completar estos datos.
            </p>
          </>
        ) : null}

        {step === "emergencia" ? (
          <FieldGrid>
            <NameFields
              keys={EMERGENCY_NAME}
              values={values.emergencia}
              errors={errors}
              idOf={idOf}
              onChange={(field, value) => update("emergencia", field, value)}
            />
            {text("emergencia", "emergencyPhone", { label: "Celular", required: true, ...phoneOptions })}
          </FieldGrid>
        ) : null}

        {step === "salud" ? (
          <>
            <FieldGrid>
              {text("salud", "eps", { label: "EPS", required: false, placeholder: "Escribe la EPS" })}
              {select("salud", "bloodType", {
                label: "Tipo de sangre",
                required: false,
                values: BLOOD_TYPES,
                value: values.salud.bloodType,
              })}
              {text("salud", "allergies", {
                label: "Alergias",
                required: false,
                placeholder: "Escribe alergias si las hay",
              })}
              {text("salud", "conditions", {
                label: "Condiciones o lesiones",
                required: false,
                placeholder: "Escribe condiciones o lesiones",
              })}
              {text("salud", "medications", {
                label: "Medicamentos",
                required: false,
                placeholder: "Escribe medicamentos actuales",
              })}
            </FieldGrid>
            <p className={note}>{HEALTH_NOTE}</p>
          </>
        ) : null}

        {step === "resumen" ? (
          <ul className="m-0 flex list-none flex-col p-0">
            {steps
              .filter((id): id is DataStep => id !== "resumen")
              .map((id) => {
                const status =
                  id === "salud"
                    ? healthAnswered
                      ? "Completo"
                      : "Opcional · sin completar"
                    : complete[id]
                      ? "Completo"
                      : "Pendiente";
                const label = id === "salud" ? "Salud (opcional)" : STEP_LABEL[id];
                return (
                  <li
                    key={id}
                    className="flex items-center justify-between gap-4 border-b border-primary-foreground/8 py-4"
                  >
                    <div>
                      <p className="m-0 text-base leading-[normal] font-semibold">{label}</p>
                      <p
                        className={cn(
                          "m-0 mt-1 text-[0.8125rem] leading-[normal] font-medium",
                          status === "Pendiente" ? "text-award" : status === "Completo" ? "text-accent" : "text-muted-foreground",
                        )}
                      >
                        {status}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => goTo(id)}
                      aria-label={`Editar ${label}`}
                      className={linkButton}
                    >
                      Editar
                    </button>
                  </li>
                );
              })}
          </ul>
        ) : null}

        <div className="mt-2 flex flex-col gap-4 md:flex-row">
          {index > 0 ? (
            <button
              type="button"
              onClick={() => goTo(steps[index - 1])}
              className={cn(secondaryButton, "w-full md:w-auto")}
            >
              Atrás
            </button>
          ) : null}
          <button
            type="submit"
            disabled={pending}
            aria-busy={pending || undefined}
            className={cn(primaryButton, "w-full md:w-auto", step === "resumen" && "md:flex-1")}
          >
            {pending ? (
              <Loader2Icon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
            ) : null}
            {step === "resumen" ? "Confirmar datos" : NEXT_LABEL[step]}
          </button>
        </div>
      </form>
    </section>
  );
}
