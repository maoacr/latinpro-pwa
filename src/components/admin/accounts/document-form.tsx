"use client";

import { cn } from "cn";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertDialog } from "radix-ui";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { ProfileScreenTitle } from "@/components/admin/athletes/athlete-profile";
import { CredentialsCard } from "@/components/admin/athletes/credentials-card";
import { BusyButton, ErrorSummary, FieldGrid, FormActions, ServerAlert } from "@/components/admin/athletes/form-parts";
import {
  note,
  primaryButton,
  rowMeta,
  rowName,
  secondaryButton,
  sectionCard,
} from "@/components/admin/athletes/styles";
import { shellGlass } from "@/components/app-shell/shell-styles";
import {
  type AccountDocument,
  type CorrectDocumentAction,
  type CorrectDocumentResult,
  DOCUMENT_FIELDS,
  type DocumentField,
  type DocumentFieldErrors,
  type DocumentFormValues,
  type DocumentRole,
  ROLE_DOC_TYPES,
  documentText,
  parseDocument,
} from "@/lib/accounts/document";
import { IDENTITY_MESSAGES, firstErrors } from "@/lib/accounts/identity-schema";

import { IDENTITY_FIELD_LABEL, IdentityFields } from "./identity-fields";

/*
 * "Corregir documento" of an athlete or a coach (owner, L86; no artboard: the fields of the
 * registration and the confirmation of the admin). The number is also the password, so a new
 * one is confirmed first and handed over with the credentials card of the registration.
 */

export const DOCUMENT_SAVED = "Documento corregido";
export const DOCUMENT_NOTE = "Si cambias el número, también cambia su contraseña. El usuario sigue igual.";
export const DOCUMENT_UNCHANGED = "Es el mismo documento. Cambia el tipo o el número.";
export const NEW_NUMBER_TEXT =
  "Su contraseña pasa a ser el número nuevo y se cierra su sesión donde esté abierta. El usuario sigue igual.";
export const SAME_NUMBER_TEXT = "El número es el mismo, así que su contraseña y su usuario siguen igual.";

const ERRORS: Record<"not-found" | "forbidden" | "error", string> = {
  "not-found": "No encontramos esta cuenta.",
  forbidden: "No tienes permiso para corregir documentos.",
  error: "No pudimos corregir el documento. Todo sigue como antes. Inténtalo de nuevo.",
};

function DocumentLine({ label, document }: { label: string; document: AccountDocument }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className={rowMeta}>{label}</dt>
      <dd className={cn(rowName, "m-0 break-words")}>{documentText(document)}</dd>
    </div>
  );
}

function ConfirmDialog({
  name,
  before,
  after,
  pending,
  onConfirm,
  onClose,
  onClosed,
}: {
  name: string;
  before: AccountDocument;
  after: AccountDocument;
  pending: boolean;
  onConfirm: () => void;
  onClose: () => void;
  /** Nothing opens this dialog but the form, so the form says where the focus goes. */
  onClosed: () => void;
}) {
  return (
    <AlertDialog.Root open onOpenChange={(open) => (open || pending ? undefined : onClose())}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-background/60" />
        <AlertDialog.Content
          onCloseAutoFocus={onClosed}
          className={cn(
            "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2.5rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-5 overflow-y-auto rounded-[1.75rem] bg-card/95 p-7 text-foreground md:w-120",
            shellGlass,
          )}
        >
          <AlertDialog.Title className="m-0 text-xl leading-[1.25] font-bold">
            ¿Corregir el documento de {name}?
          </AlertDialog.Title>
          <dl className="m-0 flex flex-col gap-3">
            <DocumentLine label="Antes" document={before} />
            <DocumentLine label="Ahora" document={after} />
          </dl>
          <AlertDialog.Description className="m-0 text-sm leading-[1.5] font-medium text-foreground">
            {before.docNumber === after.docNumber ? SAME_NUMBER_TEXT : NEW_NUMBER_TEXT}
          </AlertDialog.Description>
          <div className="mt-1 flex flex-col gap-3">
            <button
              type="button"
              className={primaryButton}
              disabled={pending}
              aria-busy={pending || undefined}
              onClick={onConfirm}
            >
              Confirmar
            </button>
            <AlertDialog.Cancel className={secondaryButton} disabled={pending}>
              Volver
            </AlertDialog.Cancel>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

type DocumentFormProps = {
  role: DocumentRole;
  name: string;
  username: string;
  current: AccountDocument;
  /** The person's screen. */
  back: { href: string; label: string };
  action: CorrectDocumentAction;
};

export function DocumentForm({ username, ...props }: DocumentFormProps) {
  const [visit, setVisit] = useState(0);
  const [handOver, setHandOver] = useState(false);

  // Next keeps visited routes alive (Activity): each visit starts from the document of today,
  // without the card or the errors of the one before.
  useLayoutEffect(
    () => () => {
      setHandOver(false);
      setVisit((count) => count + 1);
    },
    [],
  );

  if (handOver) {
    return (
      <CredentialsCard
        username={username}
        copy={{
          title: DOCUMENT_SAVED,
          text: "Su contraseña ahora es el número nuevo. Avísale, porque tiene que volver a ingresar.",
          note: "Entrega las credenciales por un canal seguro.",
          back: props.back,
        }}
      />
    );
  }
  const { docType, docNumber } = props.current;
  return <DocumentFields key={`${visit} ${docType} ${docNumber}`} {...props} onNewNumber={() => setHandOver(true)} />;
}

function DocumentFields({
  role,
  name,
  current,
  back,
  action,
  onNewNumber,
}: Omit<DocumentFormProps, "username"> & { onNewNumber: () => void }) {
  const router = useRouter();
  const baseId = useId();
  const idOf = (field: DocumentField) => `${baseId}-${field}`;
  const [values, setValues] = useState<DocumentFormValues>(current);
  const [errors, setErrors] = useState<DocumentFieldErrors>({});
  const [version, setVersion] = useState(0);
  const [serverError, setServerError] = useState<string | null>(null);
  const [change, setChange] = useState<{ before: AccountDocument; after: AccountDocument } | null>(null);
  const [pending, setPending] = useState(false);
  const submitRef = useRef<HTMLButtonElement>(null);
  /** An answer takes the focus to its own message. */
  const answered = useRef(false);

  function showErrors(fieldErrors: DocumentFieldErrors) {
    setErrors(fieldErrors);
    setVersion((count) => count + 1);
  }

  function submit() {
    setServerError(null);
    const parsed = parseDocument(role, values);
    if (!parsed.success) return showErrors(firstErrors<DocumentField>(parsed.error));
    const after = parsed.data;
    if (after.docType === current.docType && after.docNumber === current.docNumber) {
      return showErrors({ docNumber: DOCUMENT_UNCHANGED });
    }
    setErrors({});
    answered.current = false;
    setChange({ before: current, after });
  }

  async function confirm() {
    if (pending || !change) return;
    setPending(true);
    const result = await action(change.after).catch((): CorrectDocumentResult => ({ status: "error" }));
    setPending(false);
    answered.current = true;
    setChange(null);
    switch (result.status) {
      case "saved":
        if (change.before.docNumber !== change.after.docNumber) return onNewNumber();
        toast.success(DOCUMENT_SAVED);
        return router.push(back.href);
      case "invalid":
        return showErrors(result.fieldErrors);
      case "duplicate":
        return showErrors({ docNumber: IDENTITY_MESSAGES.duplicate });
      default:
        setServerError(ERRORS[result.status]);
    }
  }

  return (
    <form
      noValidate
      aria-label="Corregir documento"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="flex flex-col gap-6"
    >
      <ProfileScreenTitle title="Corregir documento" subtitle={name} />
      <ServerAlert message={serverError} />
      <ErrorSummary
        id={`${baseId}-summary`}
        version={version}
        items={DOCUMENT_FIELDS.filter((field) => errors[field]).map((field) => ({
          href: `#${idOf(field)}`,
          text: `${IDENTITY_FIELD_LABEL[field]}: ${errors[field]}`,
        }))}
      />
      <section className={cn(sectionCard, "flex flex-col gap-6")} aria-label="Documento">
        <dl className="m-0">
          <DocumentLine label="Documento actual" document={current} />
        </dl>
        <FieldGrid>
          <IdentityFields
            only={DOCUMENT_FIELDS}
            docTypes={ROLE_DOC_TYPES[role]}
            values={values}
            errors={errors}
            idOf={idOf}
            onChange={(field, value) => {
              setValues((now) => ({ ...now, [field]: value }));
              setErrors((now) => ({ ...now, [field]: undefined }));
            }}
          />
        </FieldGrid>
      </section>
      <div role="note" className={note}>
        {DOCUMENT_NOTE}
      </div>
      <FormActions>
        <BusyButton ref={submitRef} pending={pending}>
          Corregir documento
        </BusyButton>
        <Link href={back.href} className={cn(secondaryButton, "w-full md:w-auto")}>
          Cancelar
        </Link>
      </FormActions>
      {change ? (
        <ConfirmDialog
          name={name}
          {...change}
          pending={pending}
          onConfirm={() => void confirm()}
          onClose={() => setChange(null)}
          onClosed={() => {
            if (!answered.current) submitRef.current?.focus();
          }}
        />
      ) : null}
    </form>
  );
}
