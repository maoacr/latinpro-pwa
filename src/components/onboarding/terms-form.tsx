"use client";

import { cn } from "cn";
import { Loader2Icon } from "lucide-react";
import { Dialog } from "radix-ui";
import { useEffect, useId, useRef, useState } from "react";

import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldGrid, SelectControl, controlA11y } from "@/components/forms/field";
import { NAME_PARTS, NameFields, nameFieldLabels } from "@/components/forms/name-fields";
import { ADULT_DOC_TYPES, docTypeLabel } from "@/lib/accounts/doc-types";
import { EMPTY_NAME, type PersonNameValues } from "@/lib/people/full-name";
import {
  CONSENT_NAME,
  type ConsentField,
  type ConsentResult,
  type ConsentValues,
  type FieldErrors,
  RELATIONSHIPS,
  parseConsent,
} from "@/lib/onboarding/schema";

import { ErrorSummary, ServerAlert } from "./fields";
import {
  checkboxLabel,
  fieldControl,
  fieldError,
  fieldGroup,
  fieldGroupTitle,
  note,
  pageLead,
  pageTitle,
  primaryButton,
  secondaryButton,
  sheet,
} from "./styles";

/*
 * "Primer ingreso · … · terminos menor | terminos adulto | terminos nueva version |
 * terminos texto completo" with the ADR-0021 overrides (S9):
 *
 * - two separate checkboxes (terms, data policy) in every variant, new version included;
 * - minors: the guardian's name by parts (L71), document type and number, relationship and the
 *   legal-representative declaration are collected WITH the acceptance;
 * - the consent states that health data is sensitive and optional (ADR-0022).
 *
 * The button stays enabled: missing answers are shown inline and in a summary.
 */

export type TermsDocument = { kind: "terms" | "data_policy"; version: number; title: string; body: string };

export type TermsFormProps = {
  isMinor: boolean;
  variant: "first" | "new-version";
  documents: TermsDocument[];
  guardian: {
    name: PersonNameValues;
    docType: string;
    docNumber: string;
    relationship: string;
  } | null;
  action: (values: ConsentValues) => Promise<ConsentResult>;
};

export const CONSENT_SERVER_ERROR = "No pudimos registrar la aceptación. Inténtalo de nuevo.";
export const SENSITIVE_NOTE =
  "Los datos de salud son datos sensibles: responderlos es opcional y solo los ven la administración y las entrenadoras de la deportista.";
export const DECLARATION_LABEL = "Declaro que actúo como representante legal de la deportista";

const FIELD_ORDER: ConsentField[] = [
  ...NAME_PARTS.map((part) => CONSENT_NAME[part]),
  "guardianDocType",
  "guardianDocNumber",
  "guardianRelationship",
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

function CheckboxField({
  id,
  label,
  checked,
  error,
  onChange,
  hint,
}: {
  id: string;
  label: string;
  checked: boolean;
  error?: string;
  onChange: (checked: boolean) => void;
  hint?: string;
}) {
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ");
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-start gap-3">
        <Checkbox
          id={id}
          checked={checked}
          onCheckedChange={(value) => onChange(value === true)}
          aria-required="true"
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className="mt-0.5 size-6 rounded-[0.5rem]"
        />
        <label htmlFor={id} className={cn(checkboxLabel, "cursor-pointer")}>
          {label}
        </label>
      </div>
      {hint ? (
        <p id={`${id}-hint`} className="m-0 pl-9 text-[0.8125rem] leading-[1.45] text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className={cn(fieldError, "pl-9")}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

function FullText({ documents }: { documents: TermsDocument[] }) {
  return (
    <Dialog.Root>
      <Dialog.Trigger type="button" className={cn(secondaryButton, "w-full")}>
        Leer el texto completo
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-background/70" />
        <Dialog.Content
          aria-describedby={undefined}
          className={cn(
            sheet,
            "fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] overflow-y-auto md:inset-x-auto md:top-1/2 md:bottom-auto md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2",
          )}
        >
          <Dialog.Title className={pageTitle}>Texto completo</Dialog.Title>
          <div className="mt-4 flex flex-col gap-6">
            {documents.map((document) => (
              <section key={document.kind} aria-labelledby={`texto-${document.kind}`}>
                <h2 id={`texto-${document.kind}`} className="m-0 text-base leading-[1.4] font-bold">
                  {document.title}
                </h2>
                <p className="m-0 mt-1 text-[0.9375rem] leading-[1.5] text-muted-foreground">
                  Versión {document.version}
                </p>
                <p className="m-0 mt-3 text-[0.9375rem] leading-[1.55] whitespace-pre-line text-foreground">
                  {document.body}
                </p>
              </section>
            ))}
          </div>
          <div className="mt-7 flex flex-col gap-4">
            <Dialog.Close className={cn(primaryButton, "w-full")}>Entendido</Dialog.Close>
            <Dialog.Close className={cn(secondaryButton, "w-full")}>Volver</Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function TermsForm({ isMinor, variant, documents, guardian, action }: TermsFormProps) {
  const guardianName = guardian?.name ?? EMPTY_NAME;
  const [values, setValues] = useState<ConsentValues>({
    termsAccepted: false,
    dataPolicyAccepted: false,
    guardianFirstName: guardianName.firstName,
    guardianSecondName: guardianName.secondName,
    guardianFirstSurname: guardianName.firstSurname,
    guardianSecondSurname: guardianName.secondSurname,
    guardianDocType: guardian?.docType || "CC",
    guardianDocNumber: guardian?.docNumber ?? "",
    guardianRelationship: guardian?.relationship ?? "",
    declarationAccepted: false,
  });
  const [errors, setErrors] = useState<FieldErrors<ConsentField>>({});
  const [showSummary, setShowSummary] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const summaryRef = useRef<HTMLDivElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const baseId = useId();
  const idOf = (field: ConsentField) => `${baseId}-${field}`;
  const copy = termsCopy(isMinor, variant, documents);

  useEffect(() => {
    if (showSummary) summaryRef.current?.focus();
  }, [showSummary, errors]);

  useEffect(() => {
    if (serverError) alertRef.current?.focus();
  }, [serverError]);

  function update<K extends ConsentField>(field: K, value: ConsentValues[K]) {
    setValues((current) => ({ ...current, [field]: value }));
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setServerError(null);

    const parsed = parseConsent(values, isMinor);
    if (!parsed.success) {
      setErrors(parsed.fieldErrors);
      setShowSummary(true);
      return;
    }
    setErrors({});
    setShowSummary(false);

    setPending(true);
    let result: ConsentResult;
    try {
      result = await action(values);
    } catch {
      result = { status: "error" };
    }
    setPending(false);
    if (result.status === "invalid") {
      setErrors(result.fieldErrors);
      setShowSummary(true);
    } else {
      setServerError(CONSENT_SERVER_ERROR);
    }
  }

  const label: Record<ConsentField, string> = {
    ...nameFieldLabels(CONSENT_NAME, "del acudiente"),
    guardianDocType: "Tipo de documento del acudiente",
    guardianDocNumber: "Número de documento del acudiente",
    guardianRelationship: "Parentesco",
    termsAccepted: "Términos y condiciones",
    dataPolicyAccepted: "Política de tratamiento de datos",
    declarationAccepted: "Representante legal",
  };
  const summary = FIELD_ORDER.filter((field) => errors[field]).map((field) => ({
    href: `#${idOf(field)}`,
    text: `${label[field]}: ${errors[field]}`,
  }));

  return (
    <section aria-labelledby={`${baseId}-title`} className={sheet}>
      <h1 id={`${baseId}-title`} className={pageTitle}>
        {copy.title}
      </h1>
      <p className={pageLead}>{copy.lead}</p>

      <form noValidate onSubmit={handleSubmit} aria-labelledby={`${baseId}-title`} className="mt-5 flex flex-col gap-5">
        {serverError ? <ServerAlert ref={alertRef} message={serverError} /> : null}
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
          <fieldset className={fieldGroup}>
            <legend className={fieldGroupTitle}>Datos del acudiente</legend>
            <div className="flex flex-col gap-4">
              <FieldGrid>
                <NameFields keys={CONSENT_NAME} values={values} errors={errors} idOf={idOf} onChange={update} />
                <Field id={idOf("guardianDocType")} label="Tipo de documento" required error={errors.guardianDocType}>
                  <SelectControl
                    {...controlA11y(idOf("guardianDocType"), { error: errors.guardianDocType, required: true })}
                    value={values.guardianDocType}
                    onChange={(event) => update("guardianDocType", event.target.value)}
                  >
                    {ADULT_DOC_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {docTypeLabel(type)}
                      </option>
                    ))}
                  </SelectControl>
                </Field>
              </FieldGrid>
              <FieldGrid>
                <Field id={idOf("guardianDocNumber")} label="Número de documento" required error={errors.guardianDocNumber}>
                  <input
                    {...controlA11y(idOf("guardianDocNumber"), { error: errors.guardianDocNumber, required: true })}
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="Escribe el número"
                    value={values.guardianDocNumber}
                    onChange={(event) => update("guardianDocNumber", event.target.value)}
                    className={fieldControl}
                  />
                </Field>
                <Field id={idOf("guardianRelationship")} label="Parentesco" required error={errors.guardianRelationship}>
                  <SelectControl
                    {...controlA11y(idOf("guardianRelationship"), { error: errors.guardianRelationship, required: true })}
                    value={values.guardianRelationship}
                    onChange={(event) => update("guardianRelationship", event.target.value)}
                  >
                    <option value="">Elige una opción</option>
                    {RELATIONSHIPS.map((relationship) => (
                      <option key={relationship} value={relationship}>
                        {relationship}
                      </option>
                    ))}
                  </SelectControl>
                </Field>
              </FieldGrid>
            </div>
          </fieldset>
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
