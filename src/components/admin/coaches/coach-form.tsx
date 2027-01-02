"use client";

import { cn } from "cn";
import Link from "@/components/navigation/app-link";
import { useEffect, useState } from "react";

import { IdentityFields } from "@/components/admin/accounts/identity-fields";
import { type IdentityFormProblem, useIdentityForm } from "@/components/admin/accounts/use-identity-form";
import { CredentialsCard, type CredentialsCopy } from "@/components/admin/athletes/credentials-card";
import { BusyButton, ErrorSummary, FieldGrid, FormActions, ServerAlert } from "@/components/admin/athletes/form-parts";
import {
  note,
  pageSubtitle,
  pageTitle,
  secondaryButton,
  sectionCard,
  warningNote,
} from "@/components/admin/athletes/styles";
import { FreshOnVisit } from "@/components/fresh-on-visit";
import { PhotoField } from "@/components/photos/photo-field";
import { ADULT_DOC_TYPES } from "@/lib/accounts/doc-types";
import {
  COACHES_PATH,
  COACH_DUPLICATE,
  type CoachFormValues,
  type CreateCoachAction,
  parseCoachForm,
} from "@/lib/coaches/schema";
import { initialsOf, photoFormData } from "@/lib/photos/photo";

import { PhotoHeading } from "./photo-heading";

/*
 * "Admin · movil|tablet|escritorio · entrenador alta" with the ADR-0006 override (second
 * surname optional). On success the credentials card of the athletes is shown once, with
 * the copy of a coach: there is no artboard for it, and ADR-0006 hands over a coach's
 * credentials the same way.
 *
 * Her photo is optional and stays in the browser until the coach is created. If only the
 * photo fails, the credentials are still shown, with a warning.
 */

export const FORM_SUBTITLE = "Los entrenadores siempre son adultos.";
export const CREDENTIALS_NOTE = "Se generan el usuario y la contraseña. Entrégalos a la entrenadora.";
export const SERVER_ERROR = "No pudimos crear el entrenador. Inténtalo de nuevo.";
export const FORBIDDEN_ERROR = "No tienes permiso para crear entrenadores.";
export const PHOTO_FAILED =
  "El entrenador quedó creado, pero no pudimos guardar la foto. Agrégala desde Editar.";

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

/** The photo chosen for a coach who does not exist yet, with a link to show it. */
function useDraftPhoto() {
  const [draft, setDraft] = useState<{ file: Blob; url: string } | null>(null);
  useEffect(
    () => () => {
      if (draft) URL.revokeObjectURL(draft.url);
    },
    [draft],
  );
  return {
    draft,
    choose: (file: Blob) => setDraft({ file, url: URL.createObjectURL(file) }),
    clear: () => setDraft(null),
  };
}

export function CoachForm({ action }: { action: CreateCoachAction }) {
  return (
    <FreshOnVisit>
      <CoachFields action={action} />
    </FreshOnVisit>
  );
}

function CoachFields({ action }: { action: CreateCoachAction }) {
  const [created, setCreated] = useState<{ username: string; photoFailed?: true } | null>(null);
  const photo = useDraftPhoto();

  async function send(values: CoachFormValues): Promise<IdentityFormProblem | null> {
    const result = await action(values, photo.draft ? photoFormData(photo.draft.file) : undefined);
    switch (result.status) {
      case "created":
        setCreated(result);
        return null;
      case "invalid":
        return { fieldErrors: result.fieldErrors };
      case "duplicate":
        return { fieldErrors: { docNumber: COACH_DUPLICATE } };
      case "forbidden":
        return { message: FORBIDDEN_ERROR };
      case "error":
        return { message: SERVER_ERROR };
    }
  }

  const form = useIdentityForm({ initial: INITIAL, parse: parseCoachForm, send, failure: SERVER_ERROR });

  if (created) {
    return (
      <>
        {created.photoFailed ? (
          <p role="alert" className={cn(warningNote, "m-0")}>
            {PHOTO_FAILED}
          </p>
        ) : null}
        <CredentialsCard username={created.username} copy={CREDENTIALS_COPY} />
      </>
    );
  }

  return (
    <div className="flex flex-col gap-section">
      <div>
        <h2 className={pageTitle}>Nuevo entrenador</h2>
        <p className={pageSubtitle}>{FORM_SUBTITLE}</p>
      </div>

      <ServerAlert message={form.serverError} />
      <ErrorSummary {...form.summary} />

      <form
        noValidate
        onSubmit={form.handleSubmit}
        aria-label="Nuevo entrenador"
        className="flex flex-col gap-section"
      >
        <section className={sectionCard} aria-label="Foto de perfil">
          <PhotoField
            initials={initialsOf(form.values.firstName, form.values.firstSurname)}
            photoUrl={photo.draft?.url ?? null}
            confirmLabel="Usar foto"
            onPhoto={async (file) => {
              photo.choose(file);
              return null;
            }}
            onRemove={async () => {
              photo.clear();
              return null;
            }}
          >
            <PhotoHeading />
          </PhotoField>
        </section>

        <section className={sectionCard} aria-label="Identidad">
          <FieldGrid>
            <IdentityFields
              docTypes={ADULT_DOC_TYPES}
              values={form.values}
              errors={form.errors}
              idOf={form.idOf}
              onChange={form.update}
            />
          </FieldGrid>
        </section>

        <div role="note" className={note}>
          {CREDENTIALS_NOTE}
        </div>

        <FormActions>
          <BusyButton pending={form.pending}>Crear entrenador</BusyButton>
          <Link href={COACHES_PATH} className={cn(secondaryButton, "w-full md:w-auto")}>
            Cancelar
          </Link>
        </FormActions>
      </form>
    </div>
  );
}
