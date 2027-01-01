"use client";

import { cn } from "cn";
import { Loader2Icon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { NAME_PARTS, nameFieldLabels } from "@/components/forms/name-fields";
import { useActionCall } from "@/lib/actions/use-action-call";
import {
  CONSENT_NAME,
  type ConsentField,
  type ConsentResult,
  type ConsentSeen,
  type ConsentValues,
  type FieldErrors,
  parseConsent,
} from "@/lib/onboarding/schema";

import { CheckboxField } from "./checkbox-field";
import {
  ConsentGuardian,
  type GuardianContext,
  WHO_ACCEPTS,
  WHO_STAYS,
  asksWhoStays,
  firstGuardianFields,
  guardianFields,
} from "./consent-guardian";
import { ErrorSummary, ServerAlert } from "./fields";
import { FullText } from "./full-text";
import { note, pageLead, pageTitle, primaryButton, sheet } from "./styles";

/*
 * "Primer ingreso · … · terminos menor | terminos adulto | terminos nueva version |
 * terminos texto completo" with the ADR-0021 overrides (S9):
 *
 * - two separate checkboxes (terms, data policy) in every variant, new version included;
 * - minors: the guardian's name by parts (L71), document type and number, relationship and the
 *   legal-representative declaration are collected WITH the acceptance. Who the academy
 *   registered is chosen and not written again (L101, consent-guardian);
 * - the consent states that health data is sensitive and optional (ADR-0022).
 *
 * The button stays enabled: missing answers are shown inline and in a summary.
 */

export type TermsDocument = { kind: "terms" | "data_policy"; version: number; title: string; body: string };

export type TermsFormProps = {
  isMinor: boolean;
  variant: "first" | "new-version";
  documents: TermsDocument[];
  /** The guardians that are already known, for a minor. */
  guardian: GuardianContext;
  /** What this sheet shows: it is accepted only if it is still so. */
  seen: ConsentSeen;
  action: (values: ConsentValues, seen: ConsentSeen) => Promise<ConsentResult>;
};

export const CONSENT_SERVER_ERROR = "No pudimos registrar la aceptación. Inténtalo de nuevo.";
export const CONSENT_CHANGED =
  "La academia cambió algo mientras tenías esta pantalla abierta, así que todavía no aceptaste. Revisa los datos actuales.";
export const LOAD_CURRENT = "Ver los datos actuales";
export const SENSITIVE_NOTE =
  "Los datos de salud son datos sensibles: responderlos es opcional y solo los ven la administración y las entrenadoras de la deportista.";
export const DECLARATION_LABEL = "Declaro que actúo como representante legal de la deportista";

const NOTHING_ACCEPTED = { termsAccepted: false, dataPolicyAccepted: false, declarationAccepted: false };

const FIELD_ORDER: ConsentField[] = [
  "guardianId",
  ...NAME_PARTS.map((part) => CONSENT_NAME[part]),
  "guardianDocType",
  "guardianDocNumber",
  "guardianRelationship",
  "keepGuardianId",
  "termsAccepted",
  "dataPolicyAccepted",
  "declarationAccepted",
];

function versionOf(documents: TermsDocument[], kind: TermsDocument["kind"]) {
  return documents.find((document) => document.kind === kind)?.version ?? 1;
}

export function termsCopy(isMinor: boolean, variant: TermsFormProps["variant"], documents: TermsDocument[]) {
  const terms = versionOf(documents, "terms");
  const policy = versionOf(documents, "data_policy");
  if (variant === "new-version") {
    return {
      title: "Hay cambios en los términos",
      lead: "Revísalos antes de seguir usando la app.",
      terms: isMinor
        ? `Acepto la versión ${terms} de los términos como acudiente responsable`
        : `Acepto la versión ${terms} de los términos y condiciones`,
      dataPolicy: isMinor
        ? `Autorizo el tratamiento de los datos de la deportista (versión ${policy} de la política)`
        : `Acepto la versión ${policy} de la política de tratamiento de datos`,
    };
  }
  return isMinor
    ? {
        title: "Términos y condiciones",
        lead: "Como la deportista es menor de edad, los términos los acepta su acudiente.",
        terms: "Acepto los términos como acudiente responsable",
        dataPolicy: "Autorizo el tratamiento de los datos de la deportista",
      }
    : {
        title: "Términos y condiciones",
        lead: "Revisa y acepta los términos y la política de datos para continuar.",
        terms: "Acepto los términos y condiciones",
        dataPolicy: "Acepto la política de tratamiento de datos",
      };
}

export function TermsForm({ isMinor, variant, documents, guardian, seen, action }: TermsFormProps) {
  const [values, setValues] = useState<ConsentValues>({ ...NOTHING_ACCEPTED, ...firstGuardianFields(guardian) });
  const [errors, setErrors] = useState<FieldErrors<ConsentField>>({});
  const [showSummary, setShowSummary] = useState(false);
  const [failure, setFailure] = useState<"changed" | "error" | null>(null);
  const { pending, run } = useActionCall();
  const summaryRef = useRef<HTMLDivElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const baseId = useId();
  const idOf = (field: ConsentField) => `${baseId}-${field}`;
  const copy = termsCopy(isMinor, variant, documents);

  useEffect(() => {
    if (showSummary) summaryRef.current?.focus();
  }, [showSummary, errors]);

  useEffect(() => {
    if (failure) alertRef.current?.focus();
  }, [failure]);

  function update<K extends ConsentField>(field: K, value: ConsentValues[K]) {
    setValues((current) => ({ ...current, [field]: value }));
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
  }

  /** What was ticked was said by the person chosen before. */
  function choose(guardianId: string) {
    setValues({ ...NOTHING_ACCEPTED, ...guardianFields(guardian, guardianId) });
    setErrors({});
    setShowSummary(false);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setFailure(null);

    const parsed = parseConsent(values, isMinor, { asksWhoStays: asksWhoStays(guardian, values.guardianId) });
    if (!parsed.success) {
      setErrors(parsed.fieldErrors);
      setShowSummary(true);
      return;
    }
    setErrors({});
    setShowSummary(false);

    const result = await run(() => action(values, seen), { status: "error" });
    if (!result) return;
    if (result.status === "invalid") {
      setErrors(result.fieldErrors);
      setShowSummary(true);
    } else {
      setFailure(result.status);
    }
  }

  const label: Record<ConsentField, string> = {
    ...nameFieldLabels(CONSENT_NAME, "del acudiente"),
    guardianId: WHO_ACCEPTS,
    keepGuardianId: WHO_STAYS,
    guardianDocType: "Tipo de documento del acudiente",
    guardianDocNumber: "Número de documento del acudiente",
    guardianRelationship: "Parentesco",
    termsAccepted: "Términos y condiciones",
    dataPolicyAccepted: "Política de tratamiento de datos",
    declarationAccepted: "Representante legal",
  };
  const summary = FIELD_ORDER.filter((field) => errors[field]).map((field) => ({
    href: `#${idOf(field)}`,
    // A question needs no colon after it.
    text: `${label[field]}${label[field].endsWith("?") ? "" : ":"} ${errors[field]}`,
  }));

  return (
    <section aria-labelledby={`${baseId}-title`} className={sheet}>
      <h1 id={`${baseId}-title`} className={pageTitle}>
        {copy.title}
      </h1>
      <p className={pageLead}>{copy.lead}</p>

      <form noValidate onSubmit={handleSubmit} aria-labelledby={`${baseId}-title`} className="mt-5 flex flex-col gap-5">
        {failure === "changed" ? (
          <ServerAlert ref={alertRef} message={CONSENT_CHANGED} reload={LOAD_CURRENT} />
        ) : failure ? (
          <ServerAlert ref={alertRef} message={CONSENT_SERVER_ERROR} />
        ) : null}
        {showSummary && summary.length ? (
          <ErrorSummary ref={summaryRef} id={`${baseId}-summary`} items={summary} />
        ) : null}

        {variant === "new-version" ? (
          <ul className={cn(note, "list-none")}>
            {documents.map((document) => (
              <li key={document.kind}>
                {document.title} · Versión {document.version}
              </li>
            ))}
          </ul>
        ) : null}

        {isMinor ? (
          <ConsentGuardian
            context={guardian}
            values={values}
            errors={errors}
            idOf={idOf}
            onChange={update}
            onChoose={choose}
          />
        ) : null}

        <div className="flex flex-col gap-4">
          <CheckboxField
            id={idOf("termsAccepted")}
            label={copy.terms}
            checked={values.termsAccepted}
            error={errors.termsAccepted}
            onChange={(checked) => update("termsAccepted", checked)}
          />
          <CheckboxField
            id={idOf("dataPolicyAccepted")}
            label={copy.dataPolicy}
            checked={values.dataPolicyAccepted}
            error={errors.dataPolicyAccepted}
            onChange={(checked) => update("dataPolicyAccepted", checked)}
            hint={SENSITIVE_NOTE}
          />
          {isMinor ? (
            <CheckboxField
              id={idOf("declarationAccepted")}
              label={DECLARATION_LABEL}
              checked={values.declarationAccepted}
              error={errors.declarationAccepted}
              onChange={(checked) => update("declarationAccepted", checked)}
            />
          ) : null}
        </div>

        <div className="mt-4 flex flex-col gap-4">
          <button
            type="submit"
            disabled={pending}
            aria-busy={pending || undefined}
            className={cn(primaryButton, "w-full")}
          >
            {pending ? (
              <Loader2Icon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
            ) : null}
            Aceptar y continuar
          </button>
          <FullText documents={documents} />
        </div>
      </form>
    </section>
  );
}
