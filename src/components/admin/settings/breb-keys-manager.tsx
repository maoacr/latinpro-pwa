"use client";

import { cn } from "cn";
import { PlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { AlertDialog } from "radix-ui";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";

import { shellDangerText, shellGlass, shellSoftText } from "@/components/app-shell/shell-styles";
import {
  fieldControl,
  fieldError,
  fieldLabel,
  linkButton,
  optionalTag,
  primaryButton,
  requiredTag,
  secondaryButton,
} from "@/components/onboarding/styles";
import { keyLabel, keyValue, reasonBox, sectionCard, sectionTitle } from "@/components/payments/styles";
import type { DeleteBrebKeysResult, SaveBrebKeyResult } from "@/app/admin/configuracion/actions";
import {
  BREB_KEY_MESSAGES,
  type BrebKeyErrors,
  type BrebKeyFormValues,
  deleteKeysTitle,
  parseBrebKeyForm,
} from "@/lib/catalog/breb-keys";

/*
 * Bre-B keys of "Admin · movil|tablet|escritorio · configuracion" (P4c / S4; ADR-0034
 * L42, L60, L61). Each key is a card with only its own data and actions ("Editar",
 * "Eliminar"); "Agregar otra llave" belongs to the section, so it stays outside the
 * cards: next to the title on desktop, below the list on mobile. One form is open at a
 * time. The artboard shows a single placeholder key and a confirmation for several
 * ("configuracion llave eliminar"); here it confirms one key.
 */

export type ManagedBrebKey = {
  id: string;
  label: string | null;
  key: string;
  accountHolder: string | null;
  active: boolean;
};

export type BrebKeysManagerProps = {
  keys: readonly ManagedBrebKey[];
  saveAction: (id: string | null, values: BrebKeyFormValues) => Promise<SaveBrebKeyResult>;
  deleteAction: (ids: string[]) => Promise<DeleteBrebKeysResult>;
};

const SAVE_ERROR = "No pudimos guardar la llave. Inténtalo de nuevo.";
const DELETE_ERROR = "No pudimos eliminar la llave. Inténtalo de nuevo.";
const FORBIDDEN = "No tienes permiso para cambiar las llaves.";
export const KEY_MISSING = "Esta llave ya no existe. Recarga la página.";

function KeyForm({
  title,
  initial,
  onCancel,
  onSave,
}: {
  title: string;
  initial: BrebKeyFormValues;
  onCancel: () => void;
  onSave: (values: BrebKeyFormValues) => Promise<SaveBrebKeyResult>;
}) {
  const ids = { title: useId(), label: useId(), key: useId(), holder: useId() };
  const firstField = useRef<HTMLInputElement>(null);
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<BrebKeyErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => firstField.current?.focus(), []);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    const parsed = parseBrebKeyForm(values);
    setErrors(parsed.ok ? {} : parsed.errors);
    setFormError(null);
    if (!parsed.ok) return;
    setPending(true);
    let result: SaveBrebKeyResult;
    try {
      result = await onSave(values);
    } catch {
      result = { status: "error" };
    }
    setPending(false);
    if (result.status === "invalid") setErrors(result.errors);
    else if (result.status === "duplicate") setErrors({ key: BREB_KEY_MESSAGES.duplicate });
    else if (result.status === "forbidden") setFormError(FORBIDDEN);
    else if (result.status === "missing") setFormError(KEY_MISSING);
    else if (result.status === "error") setFormError(SAVE_ERROR);
  }

  const field = (
    name: keyof BrebKeyFormValues,
    id: string,
    label: string,
    required: boolean,
  ) => (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className={fieldLabel}>
          {label}
        </label>
        <span className={required ? requiredTag : optionalTag}>{required ? "Obligatorio" : "Opcional"}</span>
      </div>
      <input
        id={id}
        ref={name === "label" ? firstField : undefined}
        value={values[name]}
        onChange={(event) => setValues({ ...values, [name]: event.target.value })}
        aria-invalid={errors[name] ? true : undefined}
        aria-describedby={errors[name] ? `${id}-error` : undefined}
        className={fieldControl}
      />
      {errors[name] && (
        <p id={`${id}-error`} className={fieldError}>
          {errors[name]}
        </p>
      )}
    </div>
  );

  return (
    <form noValidate onSubmit={save} aria-labelledby={ids.title} className="flex flex-col gap-4">
      <h3 id={ids.title} className={sectionTitle}>
        {title}
      </h3>
      {field("label", ids.label, "Etiqueta", false)}
      {field("key", ids.key, "Llave Bre-B", true)}
      {field("accountHolder", ids.holder, "Titular", false)}
      {formError && (
        <p role="alert" className={fieldError}>
          {formError}
        </p>
      )}
      <div className="flex flex-col gap-3 md:flex-row">
        <button type="submit" className={primaryButton} disabled={pending} aria-busy={pending || undefined}>
          Guardar llave
        </button>
        <button type="button" className={secondaryButton} onClick={onCancel} disabled={pending}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

function DeleteKey({
  brebKey,
  deleteAction,
  onDeleted,
}: {
  brebKey: ManagedBrebKey;
  deleteAction: BrebKeysManagerProps["deleteAction"];
  /** Runs once the dialog is closed; its trigger is about to disappear with the key. */
  onDeleted: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const deleted = useRef(false);

  async function remove() {
    if (deleting) return;
    setDeleting(true);
    setError(null);
    let result: DeleteBrebKeysResult;
    try {
      result = await deleteAction([brebKey.id]);
    } catch {
      result = { status: "error" };
    }
    setDeleting(false);
    if (result.status === "saved") {
      deleted.current = true;
      setOpen(false);
      return;
    }
    setError(
      result.status === "last_key" ? BREB_KEY_MESSAGES.lastKey : result.status === "forbidden" ? FORBIDDEN : DELETE_ERROR,
    );
  }

  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => {
        if (deleting) return;
        setOpen(next);
        if (!next) setError(null);
      }}
    >
      <AlertDialog.Trigger asChild>
        <button
          type="button"
          aria-label={`Eliminar ${brebKey.key}`}
          className={cn(linkButton, "min-h-11", shellDangerText)}
        >
          Eliminar
        </button>
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-background/60" />
        <AlertDialog.Content
          onCloseAutoFocus={(event) => {
            if (!deleted.current) return;
            event.preventDefault();
            onDeleted();
          }}
          className={cn(
            "fixed top-1/2 left-1/2 z-50 flex w-[calc(100%-2.5rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-[1.75rem] bg-card/90 p-7 text-foreground md:w-120",
            shellGlass,
          )}
        >
          <AlertDialog.Title className={cn("m-0 text-xl leading-[1.25] font-bold", shellDangerText)}>
            {deleteKeysTitle(1)}
          </AlertDialog.Title>
          <div>
            <p className={keyLabel}>{brebKey.label ?? "Llave Bre-B"}</p>
            <p className={keyValue}>{brebKey.key}</p>
          </div>
          <AlertDialog.Description className={cn("m-0 text-[0.9375rem] leading-[1.55]", shellSoftText)}>
            La llave dejará de mostrarse a las deportistas. Los pagos ya enviados no cambian.
          </AlertDialog.Description>
          <p className={reasonBox}>{BREB_KEY_MESSAGES.lastKey}</p>
          {error && (
            <p role="alert" className={fieldError}>
              {error}
            </p>
          )}
          <div className="mt-2 flex flex-col gap-3">
            <button
              type="button"
              onClick={remove}
              disabled={deleting}
              aria-busy={deleting || undefined}
              className={cn(primaryButton, "bg-destructive text-primary-foreground")}
            >
              Eliminar llave
            </button>
            <AlertDialog.Cancel className={secondaryButton} disabled={deleting}>
              Cancelar
            </AlertDialog.Cancel>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

const EMPTY: BrebKeyFormValues = { label: "", key: "", accountHolder: "" };
const NEW = "new";

const focusById = (id: string) => document.getElementById(id)?.focus();

export function BrebKeysManager({ keys, saveAction, deleteAction }: BrebKeysManagerProps) {
  const router = useRouter();
  /** The open form: a key id, NEW, or none. */
  const [editing, setEditing] = useState<string | null>(null);
  const lastEditing = useRef<string | null>(null);
  const baseId = useId();
  /** Id of the button that opens a form: it is not on the page while its form is open. */
  const openerId = useCallback((form: string) => `${baseId}-${form}`, [baseId]);

  // Closing a form gives the focus back to the button that opened it.
  useEffect(() => {
    if (editing === null && lastEditing.current !== null) focusById(openerId(lastEditing.current));
    lastEditing.current = editing;
  }, [editing, openerId]);

  async function save(id: string | null, values: BrebKeyFormValues) {
    const result = await saveAction(id, values);
    if (result.status === "saved") {
      setEditing(null);
      toast.success("Llave guardada");
      router.refresh();
    }
    return result;
  }

  function onDeleted() {
    focusById(openerId(NEW));
    toast.success("Llave eliminada");
    router.refresh();
  }

  return (
    <section
      aria-labelledby="llaves-bre-b"
      className="grid gap-4 text-foreground md:grid-cols-[1fr_auto] md:items-center"
    >
      <h2 id="llaves-bre-b" className={sectionTitle}>
        Llaves Bre-B de la academia
      </h2>
      {editing === NEW ? (
        <div className={cn(sectionCard, "order-last md:order-none md:col-span-2")}>
          <KeyForm
            title="Nueva llave"
            initial={EMPTY}
            onCancel={() => setEditing(null)}
            onSave={(values) => save(null, values)}
          />
        </div>
      ) : (
        <button
          type="button"
          id={openerId(NEW)}
          onClick={() => setEditing(NEW)}
          className={cn(secondaryButton, "order-last w-full gap-2 md:order-none md:w-auto")}
        >
          <PlusIcon aria-hidden="true" className="size-5" />
          {keys.length ? "Agregar otra llave" : "Agregar llave"}
        </button>
      )}
      {keys.length > 0 && (
        <ul aria-label="Llaves Bre-B" className="m-0 flex list-none flex-col gap-4 p-0 md:col-span-2">
          {keys.map((key) => (
            <li key={key.id} className={sectionCard}>
              {editing === key.id ? (
                <KeyForm
                  title="Editar llave"
                  initial={{ label: key.label ?? "", key: key.key, accountHolder: key.accountHolder ?? "" }}
                  onCancel={() => setEditing(null)}
                  onSave={(values) => save(key.id, values)}
                />
              ) : (
                <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-6">
                  <div className="min-w-0 flex-1">
                    <p className={keyLabel}>{key.label ?? "Llave Bre-B"}</p>
                    <p className={keyValue}>{key.key}</p>
                    {key.accountHolder && <p className={cn(keyLabel, "mt-1")}>Titular: {key.accountHolder}</p>}
                    {!key.active && <p className={cn(keyLabel, "mt-1")}>Inactiva</p>}
                  </div>
                  <div className="flex items-center gap-6">
                    <button
                      type="button"
                      id={openerId(key.id)}
                      aria-label={`Editar ${key.key}`}
                      className={cn(linkButton, "min-h-11")}
                      onClick={() => setEditing(key.id)}
                    >
                      Editar
                    </button>
                    <DeleteKey brebKey={key} deleteAction={deleteAction} onDeleted={onDeleted} />
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
