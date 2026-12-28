"use client";

import { useState } from "react";
import type { z } from "zod";

import {
  PROFILE_MESSAGES,
  type ProfileActionResult,
  type ProfileFieldErrors,
  profileFieldErrors,
} from "@/lib/athletes/profile-schema";

/*
 * State of an admin profile form (S8): validates on the client with the shared
 * schema, calls the server action, and maps its result to inline errors, the error
 * summary or the server alert. Calls `onSaved` on success.
 */

export const PROFILE_SERVER_ERROR = "No pudimos guardar el cambio. Inténtalo de nuevo.";
export const PROFILE_FORBIDDEN = "No tienes permiso para cambiar esta deportista.";
export const PROFILE_CONFLICT =
  "La deportista cambió mientras tanto. Recarga la página e inténtalo de nuevo.";
export const PROFILE_NOT_FOUND = "No encontramos esta deportista.";

type Parse = (
  values: unknown,
) => { success: true; data: unknown } | { success: false; error: z.ZodError };

export function useProfileForm<V extends object>({
  baseId,
  fields,
  parse,
  action,
  onSaved,
  duplicateField,
}: {
  baseId: string;
  /** Field order and label for the error summary. */
  fields: ReadonlyArray<readonly [keyof V & string, string]>;
  parse: Parse;
  action: (values: V) => Promise<ProfileActionResult>;
  onSaved: () => void;
  /** Field that shows the "already has this modality" error. */
  duplicateField?: keyof V & string;
}) {
  const [errors, setErrors] = useState<ProfileFieldErrors>({});
  const [version, setVersion] = useState(0);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const idOf = (field: keyof V & string) => `${baseId}-${field}`;

  function showErrors(fieldErrors: ProfileFieldErrors) {
    setErrors(fieldErrors);
    setVersion((current) => current + 1);
  }

  function clearError(field: keyof V & string) {
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function submit(values: V) {
    if (pending) return;
    setServerError(null);
    const parsed = parse(values);
    if (!parsed.success) {
      showErrors(profileFieldErrors(parsed.error));
      return;
    }
    setErrors({});

    setPending(true);
    let result: ProfileActionResult;
    try {
      result = await action(values);
    } catch {
      result = { status: "error" };
    }
    setPending(false);

    switch (result.status) {
      case "saved":
        onSaved();
        return;
      case "invalid":
        showErrors(result.fieldErrors);
        return;
      case "duplicate":
        showErrors(duplicateField ? { [duplicateField]: PROFILE_MESSAGES.enrollmentDuplicate } : {});
        if (!duplicateField) setServerError(PROFILE_MESSAGES.enrollmentDuplicate);
        return;
      case "conflict":
        setServerError(PROFILE_CONFLICT);
        return;
      case "not-found":
        setServerError(PROFILE_NOT_FOUND);
        return;
      case "forbidden":
        setServerError(PROFILE_FORBIDDEN);
        return;
      case "error":
        setServerError(PROFILE_SERVER_ERROR);
    }
  }

  const summary = fields
    .filter(([field]) => errors[field])
    .map(([field, label]) => ({ href: `#${idOf(field)}`, text: `${label}: ${errors[field]}` }));

  return {
    baseId,
    errors,
    summary,
    version,
    serverError,
    pending,
    idOf,
    submit,
    clearError,
    describedBy: (field: keyof V & string) => (errors[field] ? `${idOf(field)}-error` : undefined),
    invalid: (field: keyof V & string) => (errors[field] ? true : undefined),
  };
}
