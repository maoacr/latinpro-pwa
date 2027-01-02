"use client";

import { cn } from "cn";
import Link from "@/components/navigation/app-link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { IdentityFields } from "@/components/admin/accounts/identity-fields";
import { type IdentityFormProblem, useIdentityForm } from "@/components/admin/accounts/use-identity-form";
import {
  BusyButton,
  ErrorSummary,
  Field,
  FieldGrid,
  FormActions,
  ServerAlert,
} from "@/components/admin/athletes/form-parts";
import { note, pageTitle, secondaryButton, sectionCard } from "@/components/admin/athletes/styles";
import { NO_PHONE } from "@/components/account/words";
import { READ_ONLY_TAG } from "@/components/forms/words";
import { readOnlyControl } from "@/components/onboarding/styles";
import { ProfilePhoto } from "@/components/photos/profile-photo";
import { ADULT_DOC_TYPES } from "@/lib/accounts/doc-types";
import { phoneText } from "@/lib/coach-athletes/athletes";
import type { Coach } from "@/lib/coaches/manage-coach";
import {
  COACHES_PATH,
  type CoachFormValues,
  type UpdateCoachAction,
  parseCoachNames,
} from "@/lib/coaches/schema";
import { type RemovePhotoAction, type SavePhotoAction, initialsOf } from "@/lib/photos/photo";

import { PhotoHeading } from "./photo-heading";

/*
 * "Editar entrenador" (owner request; no artboard): the fields of "entrenador alta" with
 * the coach's data. Her photo is saved on its own, right away. She signs in with the username
 * and the document, so they are read-only here: the first never changes, and the second has
 * its own screen, under this form (ADR-0006, ADR-0007, L86). Her phone is hers to change, in "Mi
 * cuenta" (ADR-0035).
 */

export const EDIT_TITLE = "Editar entrenador";
export const EDIT_SAVED = "Datos guardados";
export const SIGN_IN_NOTE =
  "El usuario no cambia. El documento se corrige aparte, porque también es su contraseña.";
export const EDIT_ERROR = "No pudimos guardar el cambio. Inténtalo de nuevo.";
export const EDIT_FORBIDDEN = "No tienes permiso para editar entrenadores.";
export const EDIT_NOT_FOUND = "No encontramos este entrenador.";

const SIGN_IN_FIELDS = ["docType", "docNumber"] as const;

const formValues = (coach: Coach): CoachFormValues => ({
  firstName: coach.firstName,
  secondName: coach.secondName ?? "",
  firstSurname: coach.firstSurname,
  secondSurname: coach.secondSurname ?? "",
  docType: coach.docType,
  docNumber: coach.docNumber,
});

export function CoachEdit({
  coach,
  photoUrl,
  updateAction,
  savePhotoAction,
  removePhotoAction,
  notice,
}: {
  coach: Coach;
  photoUrl: string | null;
  updateAction: UpdateCoachAction;
  savePhotoAction: SavePhotoAction;
  removePhotoAction: RemovePhotoAction;
  /** Under the title: what has to be seen first. */
  notice?: React.ReactNode;
}) {
  const router = useRouter();

  async function send(values: CoachFormValues): Promise<IdentityFormProblem | null> {
    const { firstName, secondName, firstSurname, secondSurname } = values;
    const result = await updateAction({ firstName, secondName, firstSurname, secondSurname });
    switch (result.status) {
      case "saved":
        toast.success(EDIT_SAVED);
        router.push(COACHES_PATH);
        return null;
      case "invalid":
        return { fieldErrors: result.fieldErrors };
      case "not-found":
        return { message: EDIT_NOT_FOUND };
      case "forbidden":
        return { message: EDIT_FORBIDDEN };
      case "error":
        return { message: EDIT_ERROR };
    }
  }

  const form = useIdentityForm({ initial: formValues(coach), parse: parseCoachNames, send, failure: EDIT_ERROR });
  const usernameId = `${form.summary.id}-username`;
  const phoneId = `${form.summary.id}-phone`;

  return (
    <div className="flex flex-col gap-section">
      <h2 className={pageTitle}>{EDIT_TITLE}</h2>
      {notice}

      <section className={sectionCard} aria-label="Foto de perfil">
        <ProfilePhoto
          initials={initialsOf(coach.firstName, coach.firstSurname)}
          photoUrl={photoUrl}
          saveAction={savePhotoAction}
          removeAction={removePhotoAction}
        >
          <PhotoHeading />
        </ProfilePhoto>
      </section>

      <ServerAlert message={form.serverError} />
      <ErrorSummary {...form.summary} />

      <form noValidate onSubmit={form.handleSubmit} aria-label={EDIT_TITLE} className="flex flex-col gap-section">
        <section className={sectionCard} aria-label="Identidad">
          <FieldGrid>
            <IdentityFields
              docTypes={ADULT_DOC_TYPES}
              values={form.values}
              errors={form.errors}
              idOf={form.idOf}
              onChange={form.update}
              readOnly={SIGN_IN_FIELDS}
            />
            <Field id={usernameId} label="Usuario" required={false} tag="Generado automáticamente">
              <input id={usernameId} readOnly value={coach.username} className={readOnlyControl} />
            </Field>
            <Field id={phoneId} label="Celular" required={false} tag={READ_ONLY_TAG}>
              <input
                id={phoneId}
                readOnly
                value={coach.phone ? phoneText(coach.phone) : NO_PHONE}
                className={readOnlyControl}
              />
            </Field>
          </FieldGrid>
        </section>

        <div role="note" className={note}>
          {SIGN_IN_NOTE}
        </div>

        <FormActions>
          <BusyButton pending={form.pending}>Guardar cambios</BusyButton>
          <Link href={COACHES_PATH} className={cn(secondaryButton, "w-full md:w-auto")}>
            Cancelar
          </Link>
        </FormActions>
      </form>
    </div>
  );
}
