"use client";

import { cn } from "cn";
import Link from "@/components/navigation/app-link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { toast } from "sonner";

import { shellDangerText } from "@/components/app-shell/shell-styles";
import { athleteProfilePath } from "@/lib/athletes/filters";
import {
  type InactivateFormValues,
  type ProfileActionResult,
  RETIRE_CONFIRMATION,
  type RetireFormValues,
  parseInactivateForm,
  parseRetireForm,
} from "@/lib/athletes/profile-schema";
import {
  REASON_SUMMARY,
  ReasonFields,
  cardText,
  cardTitle,
  dangerButton,
  dangerCard,
  infoCard,
} from "@/components/admin/accounts/status-parts";

import { BusyButton, ErrorSummary, Field, FormActions, ServerAlert } from "./form-parts";
import { fieldControl, rowMeta, secondaryButton, sectionCard } from "./styles";
import { useProfileForm } from "./use-profile-form";

/*
 * Status screens of the admin athlete profile (S8, ADR-0036):
 *
 * - "Admin · … · deportista retiro": destructive card, the designed "Motivo" select
 *   ("Selecciona un motivo") with the reason list of ADR-0036 (Lesión, Cambio de
 *   ciudad, Motivos económicos, Cambio de academia, Otro; "Otro" reveals the required
 *   "¿Cuál es el motivo?", S10) and the typed RETIRAR confirmation, required (the
 *   design marks it optional). Retiring deletes the athlete's documents immediately
 *   (ADR-0014, ADR-0033), so the card says so.
 * - "Pasar a Inactiva": no artboard; same structure and reason select as the retire
 *   screen with the informative card of "reactivar".
 * - "Admin · … · deportista reactivar": shows the readable reason; for a retired
 *   athlete it does not claim her documents are kept (they were deleted on
 *   retirement).
 */

export const INACTIVATED = "La deportista quedó Inactiva";
export const RETIRED = "La deportista quedó Retirada";
export const REACTIVATED = "La deportista quedó Activa";

export const RETIRE_TEXT =
  "Su acceso se desactiva, sale de los grupos y se cancelan sus próximas clases personalizadas. Los pagos y el historial se conservan.";
export const RETIRE_DOCUMENTS = "Sus documentos se eliminan de inmediato y no se pueden recuperar.";
export const INACTIVATE_TEXT =
  "Su acceso se desactiva hasta que la reactives y se cancelan sus próximas clases personalizadas. Los pagos y el historial se conservan.";
export const REACTIVATE_TEXT_INACTIVE = "Se restablece el acceso. Sus pagos y documentos siguen igual.";
export const REACTIVATE_TEXT_RETIRED = "Se restablece el acceso. Sus pagos siguen igual.";

function CancelLink({ athleteId }: { athleteId: string }) {
  return (
    <Link href={athleteProfilePath(athleteId)} className={cn(secondaryButton, "w-full md:w-auto")}>
      Cancelar
    </Link>
  );
}

export function InactivateForm({
  athleteId,
  name,
  action,
}: {
  athleteId: string;
  name: string;
  action: (values: InactivateFormValues) => Promise<ProfileActionResult>;
}) {
  const router = useRouter();
  const [values, setValues] = useState<InactivateFormValues>({ reasonKind: "", reasonText: "" });
  const form = useProfileForm<InactivateFormValues>({
    baseId: useId(),
    fields: REASON_SUMMARY,
    parse: parseInactivateForm,
    action,
    onSaved: () => {
      toast.success(INACTIVATED);
      router.push(athleteProfilePath(athleteId));
    },
  });

  return (
    <form
      noValidate
      aria-label="Pasar a Inactiva"
      onSubmit={(event) => {
        event.preventDefault();
        void form.submit(values);
      }}
      className="flex flex-col gap-section"
    >
      <section className={infoCard} aria-labelledby={`${form.baseId}-title`}>
        <h3 id={`${form.baseId}-title`} className={cardTitle}>
          Pasar a Inactiva a {name}
        </h3>
        <p className={cardText}>{INACTIVATE_TEXT}</p>
      </section>
      <ServerAlert message={form.serverError} />
      <ErrorSummary id={`${form.baseId}-summary`} items={form.summary} version={form.version} />
      <section className={cn(sectionCard, "flex flex-col gap-3")} aria-label="Motivo de la inactivación">
        <ReasonFields
          form={form}
          values={values}
          onChange={(field, value) => {
            setValues((current) => ({ ...current, [field]: value }));
            form.clearError(field);
          }}
        />
      </section>
      <FormActions>
        <BusyButton pending={form.pending}>Pasar a Inactiva</BusyButton>
        <CancelLink athleteId={athleteId} />
      </FormActions>
    </form>
  );
}

export function RetireForm({
  athleteId,
  name,
  action,
}: {
  athleteId: string;
  name: string;
  action: (values: RetireFormValues) => Promise<ProfileActionResult>;
}) {
  const router = useRouter();
  const [values, setValues] = useState<RetireFormValues>({
    reasonKind: "",
    reasonText: "",
    confirmation: "",
  });
  const form = useProfileForm<RetireFormValues>({
    baseId: useId(),
    fields: [...REASON_SUMMARY, ["confirmation", "Confirmación"]],
    parse: parseRetireForm,
    action,
    onSaved: () => {
      toast.success(RETIRED);
      router.push(athleteProfilePath(athleteId));
    },
  });

  function update(field: keyof RetireFormValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    form.clearError(field);
  }

  const confirmed = values.confirmation.trim() === RETIRE_CONFIRMATION;

  return (
    <form
      noValidate
      aria-label="Retirar deportista"
      onSubmit={(event) => {
        event.preventDefault();
        void form.submit(values);
      }}
      className="flex flex-col gap-section"
    >
      <section className={dangerCard} aria-labelledby={`${form.baseId}-title`}>
        <h3 id={`${form.baseId}-title`} className={cn(cardTitle, shellDangerText)}>
          Retirar a {name}
        </h3>
        <p className={cardText}>{RETIRE_TEXT}</p>
        <p className={cn(cardText, "font-semibold")}>{RETIRE_DOCUMENTS}</p>
      </section>
      <ServerAlert message={form.serverError} />
      <ErrorSummary id={`${form.baseId}-summary`} items={form.summary} version={form.version} />
      <section className={cn(sectionCard, "flex flex-col gap-3")} aria-label="Motivo y confirmación">
        <ReasonFields form={form} values={values} onChange={update} />
        <Field
          id={form.idOf("confirmation")}
          label={`Escribe ${RETIRE_CONFIRMATION} para confirmar`}
          required
          error={form.errors.confirmation}
        >
          <input
            id={form.idOf("confirmation")}
            type="text"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder={RETIRE_CONFIRMATION}
            value={values.confirmation}
            onChange={(event) => update("confirmation", event.target.value)}
            aria-required="true"
            aria-invalid={form.invalid("confirmation")}
            aria-describedby={form.describedBy("confirmation")}
            className={fieldControl}
          />
        </Field>
      </section>
      <FormActions>
        <BusyButton
          pending={form.pending}
          className={cn(
            "md:flex-1",
            confirmed ? dangerButton : "bg-primary-foreground/6 text-foreground border border-primary-foreground/18",
          )}
        >
          Retirar deportista
        </BusyButton>
        <CancelLink athleteId={athleteId} />
      </FormActions>
    </form>
  );
}

export function ReactivateForm({
  athleteId,
  name,
  status,
  reason,
  action,
}: {
  athleteId: string;
  name: string;
  status: "inactive" | "retired";
  reason: string | null;
  action: () => Promise<ProfileActionResult>;
}) {
  const router = useRouter();
  const form = useProfileForm<Record<string, never>>({
    baseId: useId(),
    fields: [],
    parse: (values) => ({ success: true, data: values }),
    action,
    onSaved: () => {
      toast.success(REACTIVATED);
      router.push(athleteProfilePath(athleteId));
    },
  });

  return (
    <form
      noValidate
      aria-label="Reactivar deportista"
      onSubmit={(event) => {
        event.preventDefault();
        void form.submit({});
      }}
      className="flex flex-col gap-section"
    >
      <section className={infoCard} aria-labelledby={`${form.baseId}-title`}>
        <h3 id={`${form.baseId}-title`} className={cardTitle}>
          Reactivar a {name}
        </h3>
        <p className={cardText}>
          {status === "retired" ? REACTIVATE_TEXT_RETIRED : REACTIVATE_TEXT_INACTIVE}
        </p>
      </section>
      <ServerAlert message={form.serverError} />
      <section className={cn(sectionCard, "flex flex-col gap-3")} aria-label="Estado actual">
        <p className="m-0 type-body leading-normal font-semibold">
          {name} volverá a estar activa en sus grupos y podrá usar la app.
        </p>
        <div className="flex flex-col gap-1">
          <p className={rowMeta}>
            {status === "retired" ? "Motivo del retiro" : "Motivo de la inactivación"}
          </p>
          <p className="m-0 type-body leading-normal font-semibold">{reason ?? "Sin motivo registrado"}</p>
        </div>
      </section>
      <FormActions>
        <BusyButton pending={form.pending}>Reactivar</BusyButton>
        <CancelLink athleteId={athleteId} />
      </FormActions>
    </form>
  );
}
