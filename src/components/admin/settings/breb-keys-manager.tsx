"use client";

import { cn } from "cn";
import { useRouter } from "next/navigation";
import { AlertDialog } from "radix-ui";
import { useId, useState } from "react";
import { toast } from "sonner";

import { shellDangerText, shellFocus, shellGlass, shellSoftText } from "@/components/app-shell/shell-styles";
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
import { keyLabel, keyValue, listCard, reasonBox, sectionTitle } from "@/components/payments/styles";
import type { DeleteBrebKeysResult, SaveBrebKeyResult } from "@/app/admin/configuracion/actions";
import {
  BREB_KEY_MESSAGES,
  type BrebKeyErrors,
  type BrebKeyFormValues,
  deleteKeysTitle,
  parseBrebKeyForm,
} from "@/lib/catalog/breb-keys";

/*
 * Bre-B keys card of "Admin · movil|tablet|escritorio · configuracion" (P4c / S4;
 * ADR-0034 L42, L60, L61): every key with its label and account holder, "Agregar llave"
 * and "Editar" (label, key and account holder), and the multi-selection delete with the
 * "configuracion llave eliminar" confirmation. The artboard shows a single placeholder
 * key; the form follows the existing form styles.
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
const DELETE_ERROR = "No pudimos eliminar las llaves. Inténtalo de nuevo.";
const FORBIDDEN = "No tienes permiso para cambiar las llaves.";
export const KEY_MISSING = "Esta llave ya no existe. Recarga la página.";

function KeyForm({
  initial,
  onCancel,
  onSave,
}: {
  initial: BrebKeyFormValues;
  onCancel: () => void;
  onSave: (values: BrebKeyFormValues) => Promise<SaveBrebKeyResult>;
}) {
  const ids = { label: useId(), key: useId(), holder: useId() };
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<BrebKeyErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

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
    <form noValidate onSubmit={save} aria-label="Datos de la llave" className="flex flex-col gap-4 py-4">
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

const EMPTY: BrebKeyFormValues = { label: "", key: "", accountHolder: "" };

export function BrebKeysManager({ keys, saveAction, deleteAction }: BrebKeysManagerProps) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function save(id: string | null, values: BrebKeyFormValues) {
    const result = await saveAction(id, values);
    if (result.status === "saved") {
      setEditing(null);
      toast.success("Llave guardada");
      router.refresh();
    }
    return result;
  }

  async function remove() {
    if (deleting) return;
    setDeleting(true);
    setDeleteError(null);
    let result: DeleteBrebKeysResult;
    try {
      result = await deleteAction(selected);
    } catch {
      result = { status: "error" };
    }
    setDeleting(false);
    if (result.status === "saved") {
      setOpen(false);
      setSelected([]);
      toast.success(selected.length === 1 ? "Llave eliminada" : "Llaves eliminadas");
      router.refresh();
      return;
    }
    setDeleteError(
      result.status === "last_key" ? BREB_KEY_MESSAGES.lastKey : result.status === "forbidden" ? FORBIDDEN : DELETE_ERROR,
    );
  }

  return (
    <section aria-labelledby="llaves-bre-b" className={cn(listCard, "py-6")}>
      <h2 id="llaves-bre-b" className={sectionTitle}>
        Llaves Bre-B de la academia
      </h2>
      <ul aria-label="Llaves Bre-B" className="m-0 list-none p-0">
        {keys.map((key) =>
          editing === key.id ? (
            <li key={key.id} className="border-b border-primary-foreground/8 last:border-b-0">
              <KeyForm
                initial={{ label: key.label ?? "", key: key.key, accountHolder: key.accountHolder ?? "" }}
                onCancel={() => setEditing(null)}
                onSave={(values) => save(key.id, values)}
              />
            </li>
          ) : (
            <li key={key.id} className="flex items-center gap-4 border-b border-primary-foreground/8 py-4 last:border-b-0">
              <input
                type="checkbox"
                aria-label={`Seleccionar ${key.key}`}
                checked={selected.includes(key.id)}
                onChange={(event) =>
                  setSelected(event.target.checked ? [...selected, key.id] : selected.filter((id) => id !== key.id))
                }
                className={cn("size-5 shrink-0 accent-primary", shellFocus)}
              />
              <div className="min-w-0 flex-1">
                <p className={keyLabel}>{key.label ?? "Llave Bre-B"}</p>
                <p className={keyValue}>{key.key}</p>
                {key.accountHolder && <p className={cn(keyLabel, "mt-1")}>Titular: {key.accountHolder}</p>}
                {!key.active && <p className={cn(keyLabel, "mt-1")}>Inactiva</p>}
              </div>
              <button
                type="button"
                aria-label={`Editar ${key.key}`}
                className={cn(linkButton, "min-h-11")}
                onClick={() => setEditing(key.id)}
              >
                Editar
              </button>
            </li>
          ),
        )}
      </ul>
      {editing === "new" ? (
        <KeyForm initial={EMPTY} onCancel={() => setEditing(null)} onSave={(values) => save(null, values)} />
      ) : (
        <div className="mt-2 flex flex-col gap-3 md:flex-row">
          <button type="button" className={secondaryButton} onClick={() => setEditing("new")}>
            Agregar llave
          </button>
          <AlertDialog.Root
            open={open}
            onOpenChange={(next) => {
              if (deleting) return;
              setOpen(next);
              if (!next) setDeleteError(null);
            }}
          >
            <AlertDialog.Trigger asChild>
              <button type="button" className={secondaryButton} disabled={selected.length === 0}>
                Eliminar llaves
              </button>
            </AlertDialog.Trigger>
            <AlertDialog.Portal>
              <AlertDialog.Overlay className="fixed inset-0 z-50 bg-background/60" />
              <AlertDialog.Content
                className={cn(
                  "fixed top-1/2 left-1/2 z-50 flex w-[calc(100%-2.5rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-[1.75rem] bg-card/90 p-7 text-foreground md:w-120",
                  shellGlass,
                )}
              >
                <AlertDialog.Title className={cn("m-0 text-xl leading-[1.25] font-bold", shellDangerText)}>
                  {deleteKeysTitle(selected.length)}
                </AlertDialog.Title>
                <AlertDialog.Description className={cn("m-0 text-[0.9375rem] leading-[1.55]", shellSoftText)}>
                  Las llaves dejarán de mostrarse a las deportistas. Los pagos ya enviados no cambian.
                </AlertDialog.Description>
                <p className={reasonBox}>{BREB_KEY_MESSAGES.lastKey}</p>
                {deleteError && (
                  <p role="alert" className={fieldError}>
                    {deleteError}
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
                    Eliminar llaves
                  </button>
                  <AlertDialog.Cancel className={secondaryButton} disabled={deleting}>
                    Cancelar
                  </AlertDialog.Cancel>
                </div>
              </AlertDialog.Content>
            </AlertDialog.Portal>
          </AlertDialog.Root>
        </div>
      )}
    </section>
  );
}
