"use client";

import { cn } from "cn";
import Link from "next/link";
import { useId, useState } from "react";

import {
  IDENTITY_FIELD_LABEL,
  IDENTITY_FIELD_ORDER,
  IdentityFields,
} from "@/components/admin/accounts/identity-fields";
import { CredentialsCard, type CredentialsCopy } from "@/components/admin/athletes/credentials-card";
import { BusyButton, ErrorSummary, ServerAlert } from "@/components/admin/athletes/form-parts";
import {
  note,
  pageSubtitle,
  pageTitle,
  secondaryButton,
  sectionCard,
} from "@/components/admin/athletes/styles";
import { Toaster } from "@/components/ui/sonner";
import {
  COACHES_PATH,
  COACH_DUPLICATE,
  type CoachField,
  type CoachFieldErrors,
  type CoachFormValues,
  type CreateCoachAction,
  type CreateCoachResult,
  coachFieldErrors,
  parseCoachForm,
} from "@/lib/coaches/schema";

/*
 * "Admin · movil|tablet|escritorio · entrenador alta" with the ADR-0006 override (second
 * surname optional). On success the credentials card of the athletes is shown once, with
 * the copy of a coach: there is no artboard for it, and ADR-0006 hands over a coach's
 * credentials the same way.
 */

export const FORM_SUBTITLE = "Los entrenadores siempre son adultos.";
export const CREDENTIALS_NOTE = "Se generan el usuario y la contraseña. Entrégalos a la entrenadora.";
export const SERVER_ERROR = "No pudimos crear el entrenador. Inténtalo de nuevo.";
export const FORBIDDEN_ERROR = "No tienes permiso para crear entrenadores.";

const CREDENTIALS_COPY: CredentialsCopy = {
  title: "Entrenador creado",
  text: "Entrega el usuario y la contraseña a la entrenadora.",
  note: "Entrega las credenciales por un canal seguro.",
  back: { href: COACHES_PATH, label: "Volver a entrenadores" },
};

const INITIAL: CoachFormValues = {
  firstName: "",
  secondName: "",
  firstSurname: "",
  secondSurname: "",
  docType: "CC",
  docNumber: "",
};

export function CoachForm({ action }: { action: CreateCoachAction }) {
  const [values, setValues] = useState(INITIAL);
  const [errors, setErrors] = useState<CoachFieldErrors>({});
  const [submits, setSubmits] = useState(0);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [created, setCreated] = useState<string | null>(null);

  const baseId = useId();
  const idOf = (field: CoachField) => `${baseId}-${field}`;

  function update(field: CoachField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function showErrors(fieldErrors: CoachFieldErrors) {
    setErrors(fieldErrors);
    setSubmits((count) => count + 1);
  }

  function showResult(result: CreateCoachResult) {
    switch (result.status) {
      case "created":
        return setCreated(result.username);
      case "invalid":
        return showErrors(result.fieldErrors);
      case "duplicate":
        return showErrors({ docNumber: COACH_DUPLICATE });
      case "forbidden":
        return setServerError(FORBIDDEN_ERROR);
      case "error":
        return setServerError(SERVER_ERROR);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setServerError(null);

    const parsed = parseCoachForm(values);
    if (!parsed.success) {
      showErrors(coachFieldErrors(parsed.error));
      return;
    }
    setErrors({});

    setPending(true);
    let result: CreateCoachResult;
    try {
      result = await action(values);
    } catch {
      result = { status: "error" };
    }
    setPending(false);
    showResult(result);
  }

  if (created) {
    return (
      <>
        <CredentialsCard username={created} copy={CREDENTIALS_COPY} />
        <Toaster position="top-center" />
      </>
    );
  }

  const summary = IDENTITY_FIELD_ORDER.filter((field) => errors[field]).map((field) => ({
    href: `#${idOf(field)}`,
    text: `${IDENTITY_FIELD_LABEL[field]}: ${errors[field]}`,
  }));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className={pageTitle}>Nuevo entrenador</h2>
        <p className={pageSubtitle}>{FORM_SUBTITLE}</p>
      </div>

      <ServerAlert message={serverError} />
      <ErrorSummary id={`${baseId}-summary`} items={summary} version={submits} />

      <form noValidate onSubmit={handleSubmit} aria-label="Nuevo entrenador" className="flex flex-col gap-6">
        <section className={sectionCard}>
          <div className="grid gap-4 md:grid-cols-2">
            <IdentityFields values={values} errors={errors} idOf={idOf} onChange={update} />
          </div>
        </section>

        <div role="note" className={note}>
          {CREDENTIALS_NOTE}
        </div>

        <div className="mt-6 flex flex-col gap-4 md:flex-row">
          <BusyButton pending={pending}>Crear entrenador</BusyButton>
          <Link href={COACHES_PATH} className={cn(secondaryButton, "w-full md:w-auto")}>
            Cancelar
          </Link>
        </div>
      </form>
    </div>
  );
}
