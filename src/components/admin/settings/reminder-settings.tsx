"use client";

import { cn } from "cn";
import Link from "@/components/navigation/app-link";
import { useId, useState } from "react";
import { toast } from "sonner";

import type { SaveRemindersResult } from "@/app/admin/configuracion/actions";
import { shellCyanText, shellFocus } from "@/components/app-shell/shell-styles";
import { FieldGrid } from "@/components/forms/field";
import { primaryButton } from "@/components/onboarding/styles";
import { rowMeta } from "@/components/payments/styles";
import { REMINDERS_PATH } from "@/lib/notices/paths";
import { REMINDER_OPTIONS, type ReminderSettings } from "@/lib/notices/settings";

import { OptionField } from "./option-field";
import { SettingsCard } from "./settings-card";

/*
 * "Recordatorios" of "Admin · movil|tablet|escritorio · configuracion". The artboard has a
 * switch per reminder with fixed times; ADR-0012 and ADR-0010 have the times as settings, so
 * here they are chosen.
 */

const SAVED = "Recordatorios guardados.";
const SAVE_ERROR = "No pudimos guardar los recordatorios. Inténtalo de nuevo.";
const FORBIDDEN = "No tienes permiso para cambiar los recordatorios.";

export function ReminderSettingsForm({
  settings,
  startsOn,
  saveAction,
}: {
  settings: ReminderSettings;
  /** "el día 6 de cada mes": when the ones of a payment start. */
  startsOn: string;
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
    <OptionField
      label={label}
      options={REMINDER_OPTIONS[name]}
      stored={settings[name]}
      value={values[name]}
      onChange={(value) => setValues({ ...values, [name]: value })}
    />
  );

  return (
    <SettingsCard
      titleId={`${id}-title`}
      title="Recordatorios"
      action={
        <Link
          href={REMINDERS_PATH}
          className={cn("rounded-lg py-1 text-[0.9375rem] leading-5 font-semibold no-underline", shellCyanText, shellFocus)}
        >
          Ver los enviados
        </Link>
      }
    >
      <form onSubmit={save} className="flex flex-col gap-4">
        <FieldGrid>
          {field("everyDays", "Pago pendiente")}
          {field("hour", "Hora del aviso de pago")}
          {field("leadMinutes", "Clase")}
        </FieldGrid>
        <p className={rowMeta}>
          {`El de pago empieza ${startsOn} y se detiene cuando la deportista sube el comprobante.`}
        </p>
        <button type="submit" disabled={pending} className={cn(primaryButton, "w-full md:w-fit")}>
          Guardar recordatorios
        </button>
      </form>
    </SettingsCard>
  );
}
