"use client";

import { cn } from "cn";
import Link from "@/components/navigation/app-link";
import { useState } from "react";

import { IdentityFields } from "@/components/admin/accounts/identity-fields";
import { type IdentityFormProblem, useIdentityForm } from "@/components/admin/accounts/use-identity-form";
import { CredentialsCard, type CredentialsCopy } from "@/components/admin/athletes/credentials-card";
import { BusyButton, ErrorSummary, FieldGrid, FormActions, ServerAlert } from "@/components/admin/athletes/form-parts";
import { note, pageSubtitle, pageTitle, secondaryButton, sectionCard } from "@/components/admin/athletes/styles";
import { FreshOnVisit } from "@/components/fresh-on-visit";
import { ADULT_DOC_TYPES } from "@/lib/accounts/doc-types";
import { IDENTITY_MESSAGES, type IdentityFormValues } from "@/lib/accounts/identity-schema";
import { ADMINS_PATH } from "@/lib/admins/paths";
import { type CreateAdminAction, parseAdminForm } from "@/lib/admins/schema";

/*
 * "Admin · movil|tablet|escritorio · cuenta admin alta" with the second surname optional
 * (ADR-0006), and the credentials card of the other registrations. Her photo and phone are hers
 * to add in "Mi cuenta".
 */

export const NEW_ADMIN_TITLE = "Nueva cuenta de admin";
export const FORM_SUBTITLE = "Podrá ver y cambiar todo, también los pagos y las otras cuentas.";
export const CREDENTIALS_NOTE =
  "El usuario se genera solo y la contraseña es el número de documento. Entrégalos en persona o por un canal seguro.";
export const SERVER_ERROR = "No pudimos crear la cuenta. Inténtalo de nuevo.";
export const FORBIDDEN_ERROR = "No tienes permiso para crear cuentas de admin.";

const CREDENTIALS_COPY: CredentialsCopy = {
  title: "Cuenta de admin creada",
  text: "Entrega el usuario y la contraseña a la persona.",
  note: "Entrega las credenciales por un canal seguro.",
  back: { href: ADMINS_PATH, label: "Volver a las cuentas" },
};

const INITIAL: IdentityFormValues = {
  firstName: "",
  secondName: "",
  firstSurname: "",
  secondSurname: "",
  docType: "CC",
  docNumber: "",
};

export function AdminForm({ action }: { action: CreateAdminAction }) {
  return (
    <FreshOnVisit>
      <AdminFields action={action} />
    </FreshOnVisit>
  );
}

function AdminFields({ action }: { action: CreateAdminAction }) {
  const [username, setUsername] = useState<string | null>(null);

  async function send(values: IdentityFormValues): Promise<IdentityFormProblem | null> {
    const result = await action(values);
    switch (result.status) {
      case "created":
        setUsername(result.username);
        return null;
      case "invalid":
        return { fieldErrors: result.fieldErrors };
      case "duplicate":
        return { fieldErrors: { docNumber: IDENTITY_MESSAGES.duplicate } };
      case "forbidden":
        return { message: FORBIDDEN_ERROR };
      case "error":
        return { message: SERVER_ERROR };
    }
  }

  const form = useIdentityForm({ initial: INITIAL, parse: parseAdminForm, send, failure: SERVER_ERROR });
  if (username) return <CredentialsCard username={username} copy={CREDENTIALS_COPY} />;

  return (
    <div className="flex flex-col gap-section">
      <div>
        <h2 className={pageTitle}>{NEW_ADMIN_TITLE}</h2>
        <p className={pageSubtitle}>{FORM_SUBTITLE}</p>
      </div>
      <ServerAlert message={form.serverError} />
      <ErrorSummary {...form.summary} />
      <form noValidate onSubmit={form.handleSubmit} aria-label={NEW_ADMIN_TITLE} className="flex flex-col gap-section">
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
          <BusyButton pending={form.pending}>Crear cuenta</BusyButton>
          <Link href={ADMINS_PATH} className={cn(secondaryButton, "w-full md:w-auto")}>
            Cancelar
          </Link>
        </FormActions>
      </form>
    </div>
  );
}
