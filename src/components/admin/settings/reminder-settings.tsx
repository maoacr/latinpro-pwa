"use client";

import { cn } from "cn";
import Link from "next/link";
import { useId, useState } from "react";
import { toast } from "sonner";

import type { SaveRemindersResult } from "@/app/admin/configuracion/actions";
import { shellCyanText, shellFocus } from "@/components/app-shell/shell-styles";
import { Field, FieldGrid, SelectControl, controlA11y } from "@/components/forms/field";
import { primaryButton } from "@/components/onboarding/styles";
import { rowMeta, sectionCard, sectionTitle } from "@/components/payments/styles";
import { REMINDERS_PATH } from "@/lib/notices/paths";
import { type Option, REMINDER_OPTIONS, type ReminderSettings } from "@/lib/notices/settings";

/*
 * "Recordatorios" of "Admin · movil|tablet|escritorio · configuracion". The artboard has a
 * switch per reminder with fixed times; ADR-0012 and ADR-0010 have the times as settings, so
 * here they are chosen.
 */

const SAVED = "Recordatorios guardados.";
const SAVE_ERROR = "No pudimos guardar los recordatorios. Inténtalo de nuevo.";
const FORBIDDEN = "No tienes permiso para cambiar los recordatorios.";

/** A value set by hand in the database is shown, and can be kept. */
function withCurrent(options: readonly Option[], current: number): readonly Option[] {
  return options.some(({ value }) => value === current) ? options : [{ value: current, label: String(current) }, ...options];
}

export function ReminderSettingsForm({
  settings,
  dueEndDay,
  saveAction,
}: {
  settings: ReminderSettings;
  /** Last day to pay on time. */
  dueEndDay: number;
  saveAction: (settings: ReminderSettings) => Promise<SaveRemindersResult>;
}) {
  const id = useId();
  const [values, setValues] = useState(settings);
  const [pending, setPending] = useState(false);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    const { status } = await saveAction(values).catch(() => ({ status: "error" as const }));
    setPending(false);
    if (status === "saved") toast.success(SAVED);
    else toast.error(status === "forbidden" ? FORBIDDEN : SAVE_ERROR);
  }

  const field = (name: keyof ReminderSettings, label: string) => (
    <Field id={`${id}-${name}`} label={label} required>
      <SelectControl
        {...controlA11y(`${id}-${name}`, { required: true })}
        value={values[name]}
        onChange={(event) => setValues({ ...values, [name]: Number(event.target.value) })}
      >
        {withCurrent(REMINDER_OPTIONS[name], settings[name]).map(({ value, label: text }) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </SelectControl>
    </Field>
  );

  return (
    <section className={sectionCard} aria-labelledby={`${id}-title`}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id={`${id}-title`} className={sectionTitle}>
          Recordatorios
        </h2>
        <Link
          href={REMINDERS_PATH}
          className={cn("rounded-lg py-1 text-[0.9375rem] font-semibold no-underline", shellCyanText, shellFocus)}
        >
          Ver los enviados
        </Link>
      </div>
      <form onSubmit={save} className="flex flex-col gap-4">
        <FieldGrid>
          {field("everyDays", "Pago pendiente")}
          {field("hour", "Hora del aviso de pago")}
          {field("leadMinutes", "Clase")}
        </FieldGrid>
        <p className={rowMeta}>
          {`El de pago empieza el día ${dueEndDay + 1} de cada mes y se detiene cuando la deportista sube el comprobante.`}
        </p>
        <button type="submit" disabled={pending} className={cn(primaryButton, "w-full md:w-fit")}>
          Guardar recordatorios
        </button>
      </form>
    </section>
  );
}
