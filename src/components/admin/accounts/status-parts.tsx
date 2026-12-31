"use client";

import { Field, SelectControl } from "@/components/forms/field";
import { fieldControl } from "@/components/forms/styles";
import { STATUS_REASON_KINDS, STATUS_REASON_LABEL } from "@/lib/athletes/status-reasons";

/*
 * Pieces of the screens that change the status of an account, athlete or coach (ADR-0036):
 * the destructive card of "deportista retiro", the informative one of "deportista reactivar"
 * and the "Motivo" select, whose list is the same for everybody (L56).
 */

export const dangerCard =
  "flex flex-col gap-3 rounded-[1.75rem] border border-[color-mix(in_srgb,color-mix(in_srgb,var(--destructive-text)_79%,var(--primary-foreground))_40%,transparent)] bg-[linear-gradient(135deg,color-mix(in_srgb,var(--destructive)_22%,transparent),color-mix(in_srgb,var(--secondary)_40%,transparent))] p-6";

export const infoCard =
  "flex flex-col gap-3 rounded-[1.75rem] border border-primary/40 bg-[linear-gradient(135deg,color-mix(in_srgb,var(--primary)_28%,transparent),color-mix(in_srgb,var(--secondary)_60%,transparent))] p-6";

export const cardTitle = "m-0 text-lg leading-[normal] font-bold";
export const cardText = "m-0 text-sm leading-[1.6] font-medium text-foreground";

export const dangerButton =
  "inline-flex h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-full border-0 bg-destructive px-6 text-base leading-[normal] font-semibold text-primary-foreground disabled:cursor-default disabled:opacity-70";

export const REASON_PLACEHOLDER = "Selecciona un motivo";
export const OTHER_REASON_LABEL = "¿Cuál es el motivo?";

type ReasonForm = {
  idOf: (field: "reasonKind" | "reasonText") => string;
  errors: Partial<Record<string, string>>;
  describedBy: (field: "reasonKind" | "reasonText") => string | undefined;
  invalid: (field: "reasonKind" | "reasonText") => true | undefined;
};

/** Designed "Motivo" select; "Otro" reveals its required free text (S10). */
export function ReasonFields({
  form,
  values,
  onChange,
}: {
  form: ReasonForm;
  values: { reasonKind: string; reasonText: string };
  onChange: (field: "reasonKind" | "reasonText", value: string) => void;
}) {
  return (
    <>
      <Field id={form.idOf("reasonKind")} label="Motivo" required error={form.errors.reasonKind}>
        <SelectControl
          id={form.idOf("reasonKind")}
          value={values.reasonKind}
          onChange={(event) => onChange("reasonKind", event.target.value)}
          aria-required="true"
          aria-invalid={form.invalid("reasonKind")}
          aria-describedby={form.describedBy("reasonKind")}
        >
          <option value="">{REASON_PLACEHOLDER}</option>
          {STATUS_REASON_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {STATUS_REASON_LABEL[kind]}
            </option>
          ))}
        </SelectControl>
      </Field>
      {values.reasonKind === "other" ? (
        <Field id={form.idOf("reasonText")} label={OTHER_REASON_LABEL} required error={form.errors.reasonText}>
          <input
            id={form.idOf("reasonText")}
            type="text"
            autoComplete="off"
            maxLength={300}
            value={values.reasonText}
            onChange={(event) => onChange("reasonText", event.target.value)}
            aria-required="true"
            aria-invalid={form.invalid("reasonText")}
            aria-describedby={form.describedBy("reasonText")}
            className={fieldControl}
          />
        </Field>
      ) : null}
    </>
  );
}

export const REASON_SUMMARY = [
  ["reasonKind", "Motivo"],
  ["reasonText", OTHER_REASON_LABEL],
] as const;
