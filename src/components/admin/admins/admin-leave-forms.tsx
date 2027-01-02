"use client";

import { cn } from "cn";
import Link from "@/components/navigation/app-link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";

import {
  REASON_SUMMARY,
  ReasonFields,
  cardText,
  cardTitle,
  dangerButton,
  dangerCard,
  infoCard,
} from "@/components/admin/accounts/status-parts";
import { BusyButton, ErrorSummary, FormActions, ServerAlert } from "@/components/admin/athletes/form-parts";
import { rowMeta, secondaryButton, sectionCard } from "@/components/admin/athletes/styles";
import { useConfirmedChange } from "@/components/admin/hours/confirmed-change";
import { shellDangerText } from "@/components/app-shell/shell-styles";
import { FreshOnVisit } from "@/components/fresh-on-visit";
import { ADMINS_PATH, adminPath } from "@/lib/admins/paths";
import { type InactivateFormValues, type ProfileFieldErrors, parseInactivateForm, profileFieldErrors } from "@/lib/athletes/profile-schema";
import type { ChangeResult } from "@/lib/hours/hours";

/*
 * "Admin · movil|tablet|escritorio · cuenta admin baja" as the screen of "Entrenadores", because
 * it asks for the reason (L56), and "Reactivar", which has no artboard.
 */

export const RETIRED = "La cuenta quedó dada de baja";
export const REACTIVATED = "La cuenta quedó activa";
export const RETIRE_TEXT =
  "Pierde el acceso de inmediato, se cierra su sesión donde esté abierta y no recibe más avisos. Su historial de cambios se conserva y puedes reactivar la cuenta.";
export const REACTIVATE_TEXT = "Recupera el acceso con el mismo usuario y contraseña, y vuelve a ver y cambiar todo.";

type FormProps = { adminId: string; name: string };

function CancelLink({ adminId }: { adminId: string }) {
  return (
    <Link href={adminPath(adminId)} className={cn(secondaryButton, "w-full md:w-auto")}>
      Cancelar
    </Link>
  );
}

type RetireProps = FormProps & { action: (values: InactivateFormValues) => Promise<ChangeResult> };

export function RetireAdminForm(props: RetireProps) {
  return (
    <FreshOnVisit>
      <RetireAdminFields {...props} />
    </FreshOnVisit>
  );
}

function RetireAdminFields({ adminId, name, action }: RetireProps) {
  const router = useRouter();
  const id = useId();
  const [values, setValues] = useState<InactivateFormValues>({ reasonKind: "", reasonText: "" });
  const [errors, setErrors] = useState<ProfileFieldErrors>({});
  const [version, setVersion] = useState(0);
  const change = useConfirmedChange<InactivateFormValues>({
    action,
    success: RETIRED,
    onSaved: () => router.push(ADMINS_PATH),
  });
  const idOf = (field: string) => `${id}-${field}`;

  function submit() {
    const parsed = parseInactivateForm(values);
    if (parsed.success) {
      setErrors({});
      return change.submit(values);
    }
    change.clearError();
    setErrors(profileFieldErrors(parsed.error));
    setVersion((current) => current + 1);
  }

  return (
    <form
      noValidate
      aria-label="Dar de baja"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="flex flex-col gap-section"
    >
      <section className={dangerCard} aria-labelledby={idOf("title")}>
        <h3 id={idOf("title")} className={cn(cardTitle, shellDangerText)}>
          ¿Dar de baja la cuenta de admin de {name}?
        </h3>
        <p className={cardText}>{RETIRE_TEXT}</p>
      </section>
      <ServerAlert message={change.error} />
      <ErrorSummary
        id={idOf("summary")}
        version={version}
        items={REASON_SUMMARY.filter(([field]) => errors[field]).map(([field, label]) => ({
          href: `#${idOf(field)}`,
          text: `${label}: ${errors[field]}`,
        }))}
      />
      <section className={cn(sectionCard, "flex flex-col gap-4")} aria-label="Motivo de la baja">
        <ReasonFields
          form={{
            idOf,
            errors,
            describedBy: (field) => (errors[field] ? `${idOf(field)}-error` : undefined),
            invalid: (field) => (errors[field] ? true : undefined),
          }}
          values={values}
          onChange={(field, value) => {
            setValues((current) => ({ ...current, [field]: value }));
            setErrors((current) => ({ ...current, [field]: undefined }));
          }}
        />
      </section>
      <FormActions>
        <BusyButton pending={change.pending} className={cn("md:flex-1", dangerButton)}>
          Dar de baja
        </BusyButton>
        <CancelLink adminId={adminId} />
      </FormActions>
    </form>
  );
}

export function ReactivateAdminForm({
  adminId,
  name,
  reason,
  action,
}: FormProps & { reason: string | null; action: () => Promise<ChangeResult> }) {
  const router = useRouter();
  const id = useId();
  const change = useConfirmedChange<null>({
    action,
    success: REACTIVATED,
    onSaved: () => router.push(adminPath(adminId)),
  });

  return (
    <form
      noValidate
      aria-label="Reactivar la cuenta"
      onSubmit={(event) => {
        event.preventDefault();
        change.submit(null);
      }}
      className="flex flex-col gap-section"
    >
      <section className={infoCard} aria-labelledby={`${id}-title`}>
        <h3 id={`${id}-title`} className={cardTitle}>
          Reactivar la cuenta de admin de {name}
        </h3>
        <p className={cardText}>{REACTIVATE_TEXT}</p>
      </section>
      <ServerAlert message={change.error} />
      <section className={cn(sectionCard, "flex flex-col gap-1")} aria-label="Estado actual">
        <p className={rowMeta}>Motivo de la baja</p>
        <p className="m-0 type-body leading-normal font-semibold">{reason}</p>
      </section>
      <FormActions>
        <BusyButton pending={change.pending}>Reactivar</BusyButton>
        <CancelLink adminId={adminId} />
      </FormActions>
    </form>
  );
}
