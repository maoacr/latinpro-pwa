"use client";

import { useId, useState } from "react";
import type { z } from "zod";

import {
  IDENTITY_FIELD_LABEL,
  IDENTITY_FIELD_ORDER,
} from "@/components/admin/accounts/identity-fields";
import {
  type CoachField,
  type CoachFieldErrors,
  type CoachFormValues,
  coachFieldErrors,
} from "@/lib/coaches/schema";

/*
 * State shared by "Nuevo entrenador" and "Editar entrenador": validates in the browser
 * with the schema of the server, sends the form once at a time and turns the answer into
 * inline errors, the linked summary or the server alert.
 */

export type CoachFormProblem = { fieldErrors: CoachFieldErrors } | { message: string };

type Parse = (values: unknown) => { success: true } | { success: false; error: z.ZodError };

export function useCoachForm({
  initial,
  parse,
  send,
  failure,
}: {
  initial: CoachFormValues;
  parse: Parse;
  /** Calls the action; answers what to show when it does not go through, or null. */
  send: (values: CoachFormValues) => Promise<CoachFormProblem | null>;
  /** Alert when the action never answers. */
  failure: string;
}) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<CoachFieldErrors>({});
  const [submits, setSubmits] = useState(0);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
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

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setServerError(null);

    const parsed = parse(values);
    if (!parsed.success) {
      showErrors(coachFieldErrors(parsed.error));
      return;
    }
    setErrors({});

    setPending(true);
    const problem = await send(values).catch(() => ({ message: failure }));
    setPending(false);
    if (!problem) return;
    if ("message" in problem) setServerError(problem.message);
    else showErrors(problem.fieldErrors);
  }

  return {
    values,
    errors,
    update,
    idOf,
    pending,
    serverError,
    handleSubmit,
    summary: {
      id: `${baseId}-summary`,
      version: submits,
      items: IDENTITY_FIELD_ORDER.filter((field) => errors[field]).map((field) => ({
        href: `#${idOf(field)}`,
        text: `${IDENTITY_FIELD_LABEL[field]}: ${errors[field]}`,
      })),
    },
  };
}
