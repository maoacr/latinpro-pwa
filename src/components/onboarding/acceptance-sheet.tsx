"use client";

import { cn } from "cn";
import { Loader2Icon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { NAME_PARTS, nameFieldLabels } from "@/components/forms/name-fields";
import { useActionCall } from "@/lib/actions/use-action-call";
import { CONSENT_NAME, type ConsentField, type ConsentValues, type FieldErrors, parseConsent } from "@/lib/onboarding/schema";

import { CheckboxField } from "./checkbox-field";
import { type GuardianFields, WHO_ACCEPTS, WHO_STAYS } from "./consent-guardian";
import { ErrorSummary, ServerAlert } from "./fields";
import { FullText } from "./full-text";
import { linkButton, pageLead, pageTitle, primaryButton, sheet } from "./styles";

/*
 * The sheet where somebody accepts the terms and the data policy (ADR-0021): the boxes, the errors and
 * the button. Who accepts, and why, is told by each screen: the terms themselves, and another main
 * guardian who takes the place (L102).
 *
 * The button stays enabled: missing answers are shown inline and in a summary.
 */

export type TermsDocument = { kind: "terms" | "data_policy"; version: number; title: string; body: string };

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

const LABEL: Record<ConsentField, string> = {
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

/** Why nothing was accepted, besides a field that is missing. */
type Failure = "changed" | "cancelled" | "error";
type Outcome = { status: "invalid"; fieldErrors: FieldErrors<ConsentField> } | { status: Failure };

export type AcceptanceForm = {
  values: ConsentValues;
  errors: FieldErrors<ConsentField>;
  idOf: (field: ConsentField) => string;
  onChange: <K extends ConsentField>(field: K, value: ConsentValues[K]) => void;
  /** Somebody else accepts: what was ticked was said by the one before. */
  onRestart: (fields: GuardianFields) => void;
};

type AcceptanceSheetProps = {
  title: string;
  lead: string;
  isMinor: boolean;
  /** What each box says. */
  terms: string;
  dataPolicy: string;
  documents: TermsDocument[];
  initial: GuardianFields;
  asksWhoStays?: (guardianId: string) => boolean;
  failures: Partial<Record<Failure, { message: string; reload?: string }>> & { error: { message: string } };
  action: (values: ConsentValues) => Promise<Outcome>;
  /** Goes on without accepting, where that is possible. */
  later?: { label: string; action: () => Promise<Outcome> };
  /** What goes over the boxes. */
  children?: (form: AcceptanceForm) => React.ReactNode;
};

export function AcceptanceSheet({
  title,
  lead,
  isMinor,
  terms,
  dataPolicy,
  documents,
  initial,
  asksWhoStays,
  failures,
  action,
  later,
  children,
}: AcceptanceSheetProps) {
  const [values, setValues] = useState<ConsentValues>({ ...NOTHING_ACCEPTED, ...initial });
  const [errors, setErrors] = useState<FieldErrors<ConsentField>>({});
  const [showSummary, setShowSummary] = useState(false);
  const [submits, setSubmits] = useState(0);
  const [failure, setFailure] = useState<Failure | null>(null);
  const { pending, run } = useActionCall();
  const summaryRef = useRef<HTMLDivElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const baseId = useId();
  const idOf = (field: ConsentField) => `${baseId}-${field}`;

  useEffect(() => {
    // Only when the form is sent: correcting a field must not take her out of it.
    if (submits) summaryRef.current?.focus();
  }, [submits]);

  useEffect(() => {
    if (failure) alertRef.current?.focus();
  }, [failure]);

  function onChange<K extends ConsentField>(field: K, value: ConsentValues[K]) {
    setValues((current) => ({ ...current, [field]: value }));
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function showErrors(fieldErrors: FieldErrors<ConsentField>) {
    setErrors(fieldErrors);
    setShowSummary(true);
    setSubmits((count) => count + 1);
  }

  function clearErrors() {
    setErrors({});
    setShowSummary(false);
  }

  function onRestart(fields: GuardianFields) {
    setValues({ ...NOTHING_ACCEPTED, ...fields });
    clearErrors();
  }

  async function send(call: () => Promise<Outcome>) {
    clearErrors();
    const result = await run<Outcome>(call, { status: "error" });
    if (!result) return;
    if (result.status === "invalid") showErrors(result.fieldErrors);
    else setFailure(result.status);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setFailure(null);
    const parsed = parseConsent(values, isMinor, { asksWhoStays: asksWhoStays?.(values.guardianId) });
    if (!parsed.success) return showErrors(parsed.fieldErrors);
    void send(() => action(values));
  }

  const summary = FIELD_ORDER.filter((field) => errors[field]).map((field) => ({
    href: `#${idOf(field)}`,
    // A question needs no colon after it.
    text: `${LABEL[field]}${LABEL[field].endsWith("?") ? "" : ":"} ${errors[field]}`,
  }));
  const box = (field: "termsAccepted" | "dataPolicyAccepted" | "declarationAccepted", label: string, hint?: string) => (
    <CheckboxField
      id={idOf(field)}
      label={label}
      checked={values[field]}
      error={errors[field]}
      onChange={(checked) => onChange(field, checked)}
      hint={hint}
    />
  );

  return (
    <section aria-labelledby={`${baseId}-title`} className={sheet}>
      <h1 id={`${baseId}-title`} className={pageTitle}>
        {title}
      </h1>
      <p className={pageLead}>{lead}</p>

      <form noValidate onSubmit={handleSubmit} aria-labelledby={`${baseId}-title`} className="mt-3 flex flex-col gap-section">
        {failure ? <ServerAlert ref={alertRef} {...(failures[failure] ?? failures.error)} /> : null}
        {showSummary && summary.length ? (
          <ErrorSummary ref={summaryRef} id={`${baseId}-summary`} items={summary} />
        ) : null}

        {children?.({ values, errors, idOf, onChange, onRestart })}

        <div className="flex flex-col gap-stack">
          {box("termsAccepted", terms)}
          {box("dataPolicyAccepted", dataPolicy, SENSITIVE_NOTE)}
          {isMinor ? box("declarationAccepted", DECLARATION_LABEL) : null}
        </div>

        <div className="mt-3 flex flex-col gap-stack">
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
          {later ? (
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setFailure(null);
                void send(later.action);
              }}
              className={cn(linkButton, "min-h-11 self-center rounded-inner px-4")}
            >
              {later.label}
            </button>
          ) : null}
        </div>
      </form>
    </section>
  );
}
