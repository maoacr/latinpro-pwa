"use client";

import { cn } from "cn";
import Link from "@/components/navigation/app-link";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";

import { rowMeta, rowName, sectionCard, secondaryButton } from "@/components/admin/athletes/styles";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Field, controlA11y } from "@/components/forms/field";
import { PERMISSION_NAME } from "@/components/image-use/words";
import { fieldControl, fieldError, linkButton, primaryButton } from "@/components/onboarding/styles";
import { badgeTones } from "@/components/payments/styles";
import { athleteFiltersHref, parseAthleteFilters } from "@/lib/athletes/filters";
import {
  type Audience,
  DOCUMENT_MESSAGES,
  DOCUMENT_NAME_MAX,
  nameError,
  peopleCount,
} from "@/lib/documents/document";
import type {
  RequestedDocument,
  SaveRequestAction,
  SaveRequestResult,
  SwitchRequestAction,
} from "@/lib/documents/requests";
import type { ImageProgress } from "@/lib/image-use/data";

import { NO_LONGER_ASKED } from "./checklist";
import { documentActions, documentRow, documentText } from "./styles";

/*
 * What the academy requests to its athletes or to its coaches, and how many delivered each one
 * (ADR-0033, L88). It has no artboard: the rows and the inline form are the ones of the Bre-B
 * keys in "Configuración".
 */

export const TITLE = "Documentos solicitados";
export const NAME_LABEL = "Nombre del documento";
export const NONE_TEXT: Record<Audience, string> = {
  athlete: "Agrega el primero, por ejemplo «Certificado médico». Cada deportista lo verá como pendiente.",
  coach: "Agrega el primero, por ejemplo «Hoja de vida». Cada entrenador lo verá como pendiente.",
};
export const PERMISSION_FIXED = "Lo pide la app a todas. No se edita ni se quita.";
export const WITHOUT_PERMISSION = "Ver sin permiso";
export const ADDED = "Documento agregado a la lista";
export const RENAMED = "Nombre actualizado";
export const SWITCHED = { on: "Se pide de nuevo", off: "Ya no se pide" };
export const SWITCH_ERROR = "No pudimos cambiar el documento. Inténtalo de nuevo.";

const SAVE_PROBLEMS: Record<Exclude<SaveRequestResult["status"], "saved">, string> = {
  exists: "Ya está en la lista.",
  "switched-off": "Ya está en la lista, pero dejó de pedirse. Usa «Volver a pedir».",
  invalid: DOCUMENT_MESSAGES.nameRequired,
  "not-found": "Este documento ya no existe. Recarga la página.",
  forbidden: "No tienes permiso para cambiar los documentos solicitados.",
  error: "No pudimos guardar el documento. Inténtalo de nuevo.",
};

/** One field and its button on the same line, for adding and for correcting a name. */
function NameForm({
  label,
  initial = "",
  confirm,
  save,
  onCancel,
}: {
  label: string;
  initial?: string;
  confirm: string;
  /** Answers the problem to show under the field, or null when it is saved. */
  save: (name: string) => Promise<string | null>;
  onCancel?: () => void;
}) {
  const id = useId();
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const fieldRef = useRef<HTMLInputElement>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    let problem = nameError(name);
    if (!problem) {
      setPending(true);
      problem = await save(name);
      setPending(false);
    }
    setError(problem);
    if (problem) fieldRef.current?.focus();
    else setName(initial);
  }

  return (
    <form
      noValidate
      onSubmit={submit}
      aria-label={label}
      className="grid w-full gap-x-4 gap-y-3 md:grid-cols-[minmax(0,1fr)_auto] md:gap-y-0"
    >
      <Field id={id} label={NAME_LABEL} required error={error ?? undefined} announceError>
        <input
          {...controlA11y(id, { error: error ?? undefined, required: true })}
          ref={fieldRef}
          type="text"
          autoComplete="off"
          autoFocus={Boolean(onCancel)}
          maxLength={DOCUMENT_NAME_MAX}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setError(null);
          }}
          className={fieldControl}
        />
      </Field>
      <div className="flex flex-col gap-3 md:row-start-2 md:flex-row">
        <button type="submit" disabled={pending} aria-busy={pending || undefined} className={cn(primaryButton, "h-13 min-w-32")}>
          {confirm}
        </button>
        {onCancel ? (
          <button type="button" onClick={onCancel} disabled={pending} className={cn(secondaryButton, "h-13 min-w-32")}>
            Cancelar
          </button>
        ) : null}
      </div>
    </form>
  );
}

function SwitchOff({ request, audience, run }: { request: RequestedDocument; audience: Audience; run: () => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const kept =
    request.files === 0
      ? ""
      : request.files === 1
        ? " El archivo ya entregado se conserva."
        : ` Los ${request.files.toLocaleString("es-CO")} archivos ya entregados se conservan.`;

  async function confirm() {
    setPending(true);
    const done = await run();
    setPending(false);
    setError(done ? null : SWITCH_ERROR);
    if (done) setOpen(false);
  }

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setError(null);
      }}
      trigger={
        <button type="button" aria-label={`Dejar de pedir ${request.name}`} className={cn(linkButton, "min-h-11")}>
          Dejar de pedir
        </button>
      }
      title={`¿Dejar de pedir «${request.name}»?`}
      text={`${audience === "athlete" ? "Las deportistas" : "Los entrenadores"} dejarán de verlo como pendiente.${kept}`}
      confirm="Dejar de pedir"
      pending={pending}
      error={error}
      onConfirm={() => void confirm()}
    />
  );
}

export function RequestedDocuments({
  audience,
  requests,
  permission = null,
  saveRequest,
  switchRequest,
}: {
  audience: Audience;
  requests: readonly RequestedDocument[];
  /** Of the athletes: how many gave the permission of photos and videos (ADR-0040). */
  permission?: ImageProgress | null;
  saveRequest: SaveRequestAction;
  switchRequest: SwitchRequestAction;
}) {
  const titleId = useId();
  const [editing, setEditing] = useState<string | null>(null);

  async function save(requestId: string | null, name: string): Promise<string | null> {
    const { status } = await saveRequest(requestId, name).catch((): SaveRequestResult => ({ status: "error" }));
    if (status !== "saved") return SAVE_PROBLEMS[status];
    toast.success(requestId ? RENAMED : ADDED);
    setEditing(null);
    return null;
  }

  async function switchTo(requestId: string, active: boolean): Promise<boolean> {
    const { status } = await switchRequest(requestId, active).catch(() => ({ status: "error" as const }));
    if (status === "saved") toast.success(active ? SWITCHED.on : SWITCHED.off);
    return status === "saved";
  }

  return (
    <section className={cn(sectionCard, "flex flex-col gap-6")} aria-labelledby={titleId}>
      <div className="flex flex-col gap-1">
        <h2 id={titleId} className="m-0 text-lg leading-[1.3] font-bold">
          {TITLE}
        </h2>
        {requests.length ? null : <p className={rowMeta}>{NONE_TEXT[audience]}</p>}
      </div>
      {requests.length || permission ? (
        <ul className="m-0 list-none p-0">
          {permission ? <Permission progress={permission} /> : null}
          {requests.map((request) => (
            <li key={request.id} className={documentRow}>
              {editing === request.id ? (
                <NameForm
                  label={`Editar ${request.name}`}
                  initial={request.name}
                  confirm="Guardar"
                  save={(name) => save(request.id, name)}
                  onCancel={() => setEditing(null)}
                />
              ) : (
                <>
                  <div className={documentText}>
                    <p className={cn(rowName, "break-words", !request.active && "text-muted-foreground")}>{request.name}</p>
                    {request.active ? (
                      <p className={rowMeta}>
                        Entregado por {request.delivered.toLocaleString("es-CO")} de {peopleCount(request.people, audience)}
                      </p>
                    ) : (
                      <p className="m-0 mt-1 flex">
                        <span className={badgeTones.neutral}>{NO_LONGER_ASKED}</span>
                      </p>
                    )}
                  </div>
                  <div className={cn(documentActions, "gap-5")}>
                    <button
                      type="button"
                      aria-label={`Editar ${request.name}`}
                      onClick={() => setEditing(request.id)}
                      className={cn(linkButton, "min-h-11")}
                    >
                      Editar
                    </button>
                    {request.active ? (
                      <SwitchOff request={request} audience={audience} run={() => switchTo(request.id, false)} />
                    ) : (
                      <SwitchOn name={request.name} run={() => switchTo(request.id, true)} />
                    )}
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      <NameForm label="Agregar documento" confirm="Agregar" save={(name) => save(null, name)} />
    </section>
  );
}

/** The app asks for it, so it has a name and a progress but nothing to edit. */
function Permission({ progress: { people, authorized, pending } }: { progress: ImageProgress }) {
  return (
    <li className={documentRow}>
      <div className={documentText}>
        <p className={cn(rowName, "break-words")}>{PERMISSION_NAME}</p>
        <p className={rowMeta}>
          {`Con permiso ${authorized.toLocaleString("es-CO")} de ${peopleCount(people, "athlete")}. `}
          {pending ? `${pending.toLocaleString("es-CO")} sin responder.` : "Respondieron todas."}
        </p>
        <p className={rowMeta}>{PERMISSION_FIXED}</p>
      </div>
      <div className={documentActions}>
        <Link
          href={athleteFiltersHref(parseAthleteFilters({}), { photos: "no" })}
          className={cn(linkButton, "inline-flex min-h-11 items-center rounded-lg no-underline")}
        >
          {WITHOUT_PERMISSION}
        </Link>
      </div>
    </li>
  );
}

/** Asking again loses nothing, so it does not ask first. */
function SwitchOn({ name, run }: { name: string; run: () => Promise<boolean> }) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function ask() {
    if (pending) return;
    setPending(true);
    setFailed(!(await run()));
    setPending(false);
  }

  return (
    <div className="flex flex-col items-end">
      <button
        type="button"
        aria-label={`Volver a pedir ${name}`}
        aria-busy={pending || undefined}
        onClick={() => void ask()}
        className={cn(linkButton, "min-h-11")}
      >
        Volver a pedir
      </button>
      {failed ? (
        <p role="alert" className={fieldError}>
          {SWITCH_ERROR}
        </p>
      ) : null}
    </div>
  );
}
