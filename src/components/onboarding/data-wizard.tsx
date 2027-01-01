"use client";

import { cn } from "cn";
import { Loader2Icon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { useActionCall } from "@/lib/actions/use-action-call";
import { type HealthData, hasHealthData } from "@/lib/health/health-data";
import type { Seen } from "@/lib/onboarding/contact-data";
import type { ProfileIdentity, SavedGuardian } from "@/lib/onboarding/personal-data";
import {
  type CompleteResult,
  type DataStep,
  STEP_LABEL,
  type StepId,
  type StepResult,
  type StepValues,
  bogotaToday,
  parseGuardianContact,
  parseStep,
  stepsFor,
} from "@/lib/onboarding/schema";

import {
  ContactStepFields,
  EmergencyStepFields,
  type FieldsProps,
  GuardianStepFields,
  IdentityStepFields,
  errorItems,
  withoutErrors,
} from "./data-fields";
import { ErrorSummary, ServerAlert } from "./fields";
import { HEALTH_NOTE, HealthStepFields } from "./health-fields";
import { card, linkButton, note, pageLead, pageTitle, primaryButton, secondaryButton, stepLabel } from "./styles";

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
export const DATA_CHANGED =
  "Estos datos ya se guardaron desde otra pantalla, así que no los cambiamos. Carga los datos actuales y revísalos.";
export const LOAD_CURRENT = "Cargar los datos actuales";
export const INCOMPLETE_ERROR = "Completa las secciones pendientes antes de confirmar.";

export type DataWizardProps = {
  isMinor: boolean;
  profile: ProfileIdentity;
  /** Who accepted the terms: only her phone is asked. Null when nobody did for her. */
  mainGuardian: SavedGuardian | null;
  initialValues: StepValues;
  /** Each step as it is saved, so an older copy of this form never overwrites it. */
  initialSeen: Record<DataStep, Seen>;
  initialComplete: Record<DataStep, boolean>;
  initialHealthAnswered: boolean;
  initialStep: StepId;
  saveAction: (step: DataStep, values: StepValues[DataStep], seen: Seen) => Promise<StepResult>;
  completeAction: () => Promise<CompleteResult>;
};

const GUARDIAN_NOTE = "Como es menor de edad, el acudiente debe aceptar los términos y completar estos datos.";
export const MAIN_GUARDIAN_NOTE =
  "El acudiente principal es quien aceptó los términos. Revisa su celular y, si hay otro acudiente, sus datos.";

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
  mainGuardian,
  initialValues,
  initialSeen,
  initialComplete,
  initialHealthAnswered,
  initialStep,
  saveAction,
  completeAction,
}: DataWizardProps) {
  const steps = stepsFor(isMinor);
  const [step, setStep] = useState<StepId>(steps.includes(initialStep) ? initialStep : steps[0]);
  const [values, setValues] = useState<StepValues>(initialValues);
  const [seen, setSeen] = useState(initialSeen);
  const [complete, setComplete] = useState(initialComplete);
  const [healthAnswered, setHealthAnswered] = useState(initialHealthAnswered);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  /** How many times the step was sent with errors: 0 shows no summary. */
  const [failedSends, setFailedSends] = useState(0);
  const [serverError, setServerError] = useState<string | null>(null);
  const { pending, run } = useActionCall();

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

  // When she sends it, never while she corrects it: on a phone that closes the keyboard.
  useEffect(() => {
    if (failedSends) summaryRef.current?.focus();
  }, [failedSends]);

  useEffect(() => {
    if (serverError) alertRef.current?.focus();
  }, [serverError]);

  const index = steps.indexOf(step);
  const birthDate = values.identidad.birthDate || null;

  function goTo(next: StepId) {
    setErrors({});
    setFailedSends(0);
    setServerError(null);
    setStep(next);
  }

  function update<S extends DataStep, K extends keyof StepValues[S]>(
    stepId: S,
    field: K,
    value: StepValues[S][K],
    errorAt = String(field),
  ) {
    setValues((current) => ({ ...current, [stepId]: { ...current[stepId], [field]: value } }));
    setErrors((current) => withoutErrors(current, errorAt));
  }

  function showErrors(fieldErrors: Record<string, string | undefined>) {
    setErrors(fieldErrors);
    setFailedSends((count) => count + 1);
  }

  async function saveCurrent(dataStep: DataStep) {
    setServerError(null);
    const parsed =
      dataStep === "acudiente" && mainGuardian
        ? parseGuardianContact(values.acudiente)
        : parseStep(dataStep, values[dataStep], bogotaToday(), birthDate);
    if (!parsed.success) {
      showErrors(parsed.fieldErrors as Record<string, string>);
      return;
    }
    const result = await run(() => saveAction(dataStep, values[dataStep], seen[dataStep]), { status: "error" });
    if (!result) return;
    if (result.status === "invalid") {
      showErrors(result.fieldErrors);
      return;
    }
    if (result.status !== "saved") {
      setServerError(result.status === "changed" ? DATA_CHANGED : DATA_SERVER_ERROR);
      return;
    }
    setSeen((current) => ({ ...current, [dataStep]: result.seen }));
    setComplete((current) => ({ ...current, [dataStep]: true }));
    if (dataStep === "salud") {
      setHealthAnswered(hasHealthData(parsed.data as HealthData));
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
    const result = await run(completeAction, { status: "error" });
    if (!result) return;
    setServerError(result.status === "incomplete" ? INCOMPLETE_ERROR : DATA_SERVER_ERROR);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (step === "resumen") await confirm();
    else await saveCurrent(step);
  }

  const summary = errorItems(errors, idOf);

  /** What the fields of a step need. */
  const form = <S extends DataStep>(stepId: S): FieldsProps<StepValues[S]> => ({
    values: values[stepId],
    errors,
    idOf,
    onChange: (field, value, at) => update(stepId, field, value, at),
  });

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

      {serverError ? (
        <ServerAlert
          ref={alertRef}
          message={serverError}
          reload={serverError === DATA_CHANGED ? LOAD_CURRENT : undefined}
        />
      ) : null}
      {failedSends && summary.length ? (
        <ErrorSummary ref={summaryRef} id={`${baseId}-summary`} items={summary} />
      ) : null}

      <form noValidate onSubmit={handleSubmit} aria-labelledby={`${baseId}-title`} className="flex flex-col gap-5">
        {step === "identidad" ? (
          <>
            <p className={note}>
              El club ya registró algunos datos de la deportista. Revísalos, completa los que faltan y
              avísanos si algo está mal.
            </p>
            <IdentityStepFields {...form("identidad")} profile={profile} />
          </>
        ) : null}

        {step === "contacto" ? <ContactStepFields {...form("contacto")} /> : null}

        {step === "acudiente" ? (
          <>
            <GuardianStepFields {...form("acudiente")} main={mainGuardian} />
            <p className={note}>{mainGuardian ? MAIN_GUARDIAN_NOTE : GUARDIAN_NOTE}</p>
          </>
        ) : null}

        {step === "emergencia" ? <EmergencyStepFields {...form("emergencia")} /> : null}

        {step === "salud" ? (
          <>
            <HealthStepFields {...form("salud")} birthDate={birthDate} />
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
