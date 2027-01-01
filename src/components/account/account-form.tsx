"use client";

import { cn } from "cn";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { toast } from "sonner";

import { BusyButton, ErrorSummary, FormActions, ServerAlert } from "@/components/admin/athletes/form-parts";
import { note as noteClass, secondaryButton, sectionCard } from "@/components/admin/athletes/styles";
import { FreshOnVisit } from "@/components/fresh-on-visit";
import { useLeaveGuard } from "@/components/leave-guard";
import { type FieldsProps, errorItems } from "@/components/onboarding/data-fields";
import type { AccountResult } from "@/lib/accounts/account-schema";
import { useActionCall } from "@/lib/actions/use-action-call";

/*
 * Form of one section of "Mi cuenta" (brief 4.5): "Guardar" and "Cancelar", errors in each field
 * and in a summary, "¿Salir sin guardar?" and the toast "Datos actualizados". The fields belong
 * to each section.
 */

export const SAVED = "Datos actualizados";
export const SAVE_ERROR = "No pudimos guardar tus datos. Inténtalo de nuevo.";
export const UNSAVED_TEXT = "Tienes cambios sin guardar en tus datos.";

type Parsed = { success: true } | { success: false; fieldErrors: Record<string, string | undefined> };

type AccountFormProps<V extends object> = {
  title: string;
  note?: string;
  /** What is saved now. */
  initial: V;
  parse: (values: V) => Parsed;
  saveAction: (values: V) => Promise<AccountResult>;
  /** Something she should know about what she saved, under the toast. */
  afterSaving?: (values: V) => string | undefined;
  backHref: string;
  /** Names of the fields in the error summary, when they are not the ones of the personal data. */
  fieldLabels?: Record<string, string>;
  children: (form: FieldsProps<V>) => React.ReactNode;
};

/**
 * Next keeps visited screens alive: each visit starts from what is saved, also when the new data
 * arrives after the screen is shown again (the key).
 */
export function AccountForm<V extends object>(props: AccountFormProps<V>) {
  return (
    <FreshOnVisit>
      <Form key={JSON.stringify(props.initial)} {...props} />
    </FreshOnVisit>
  );
}

function Form<V extends object>({
  title,
  note,
  initial,
  parse,
  saveAction,
  afterSaving,
  backHref,
  fieldLabels,
  children,
}: AccountFormProps<V>) {
  const router = useRouter();
  const baseId = useId();
  const idOf = (field: string) => `${baseId}-${field}`;
  const [values, setValues] = useState(initial);
  const [baseline, setBaseline] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [submits, setSubmits] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const { pending, run } = useActionCall();
  const guard = useLeaveGuard({
    isDirty: JSON.stringify(values) !== JSON.stringify(baseline),
    text: UNSAVED_TEXT,
    onDiscard: () => setValues(baseline),
  });

  function showErrors(fieldErrors: Record<string, string | undefined>) {
    setErrors(fieldErrors);
    setSubmits((count) => count + 1);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    setProblem(null);
    const parsed = parse(values);
    if (!parsed.success) return showErrors(parsed.fieldErrors);
    setErrors({});

    const result = await run(() => saveAction(values), { status: "error" });
    if (!result) return;
    if (result.status === "invalid") return showErrors(result.fieldErrors);
    if (result.status === "error") return setProblem(SAVE_ERROR);
    setBaseline(values);
    toast.success(SAVED, { description: afterSaving?.(values) });
    router.push(backHref);
  }

  const form: FieldsProps<V> = {
    values,
    errors,
    idOf,
    onChange: (field, value) => {
      setValues((current) => ({ ...current, [field]: value }));
      setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
    },
  };

  return (
    <form noValidate onSubmit={submit} aria-labelledby={`${baseId}-title`} className="flex flex-col gap-6">
      <ServerAlert message={problem} />
      <ErrorSummary id={`${baseId}-summary`} version={submits} items={errorItems(errors, idOf, fieldLabels)} />
      <section className={cn(sectionCard, "flex flex-col gap-6")} aria-labelledby={`${baseId}-title`}>
        <h2 id={`${baseId}-title`} className="m-0 text-lg leading-[1.3] font-bold">
          {title}
        </h2>
        {children(form)}
        {note ? <p className={cn(noteClass, "m-0")}>{note}</p> : null}
      </section>
      <FormActions>
        <BusyButton pending={pending}>Guardar</BusyButton>
        <Link href={backHref} className={cn(secondaryButton, "w-full md:w-auto")}>
          Cancelar
        </Link>
      </FormActions>
      {guard.dialog}
    </form>
  );
}
