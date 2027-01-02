"use client";

import { cn } from "cn";
import { useId, useState } from "react";
import { toast } from "sonner";

import type { SaveRulesResult } from "@/app/admin/configuracion/actions";
import { FieldGrid } from "@/components/forms/field";
import { primaryButton } from "@/components/onboarding/styles";
import {
  type AcademyRules,
  type AcademySettings,
  RULE_HINTS,
  RULE_OPTIONS,
  type RulesChange,
  dueDayHint,
} from "@/lib/catalog/academy-rules";

import { OptionField } from "./option-field";
import { SettingsCard } from "./settings-card";

/*
 * "Reglas de la academia" (ADR-0036). No artboard has these fields: they follow the card of the
 * reminders, and each one says what it does and from when.
 */

const MESSAGES: Record<SaveRulesResult["status"], string> = {
  saved: "Reglas guardadas.",
  month_changed: "Empezó otro mes. Revisa desde cuándo aplica el día de pago y guarda de nuevo.",
  forbidden: "No tienes permiso para cambiar las reglas.",
  error: "No pudimos guardar las reglas. Inténtalo de nuevo.",
};

export function AcademyRulesForm({
  settings: { rules, dueDayChange },
  saveAction,
}: {
  settings: AcademySettings;
  saveAction: (change: RulesChange, fromMonth: string) => Promise<SaveRulesResult>;
}) {
  const id = useId();
  // Only what is touched: the rest always shows, and keeps, what another admin may have saved.
  const [change, setChange] = useState<RulesChange>({});
  const [pending, setPending] = useState(false);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    const { status } = await saveAction(change, dueDayChange.fromMonth).catch(() => ({ status: "error" as const }));
    setPending(false);
    if (status !== "saved") return void toast.error(MESSAGES[status]);
    setChange({});
    toast.success(MESSAGES.saved);
  }

  const field = (rule: keyof AcademyRules, label: string, hint: string) => (
    <OptionField
      label={label}
      options={RULE_OPTIONS[rule]}
      stored={rules[rule]}
      value={change[rule] ?? rules[rule]}
      hint={hint}
      onChange={(value) => setChange({ ...change, [rule]: value === rules[rule] ? undefined : value })}
    />
  );

  return (
    <SettingsCard titleId={`${id}-title`} title="Reglas de la academia">
      <form onSubmit={save} aria-labelledby={`${id}-title`} className="flex flex-col gap-stack">
        <FieldGrid>
          {field("dueDay", "Último día para pagar", dueDayHint(change.dueDay ?? rules.dueDay, dueDayChange))}
          {field("retentionMonths", "Conservar los comprobantes", RULE_HINTS.retentionMonths)}
          {field("coachDays", "Plazo para marcar asistencia", RULE_HINTS.coachDays)}
          {field("noticeHours", "Aviso para una personalizada", RULE_HINTS.noticeHours)}
          {field("maxPerHour", "Personalizadas a la misma hora", RULE_HINTS.maxPerHour)}
        </FieldGrid>
        <button type="submit" disabled={pending} className={cn(primaryButton, "w-full md:w-fit")}>
          Guardar reglas
        </button>
      </form>
    </SettingsCard>
  );
}
