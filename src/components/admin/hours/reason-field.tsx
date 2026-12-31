"use client";

import { useState } from "react";

import { Field, SelectControl, controlA11y } from "@/components/admin/athletes/form-parts";
import { fieldControl } from "@/components/admin/athletes/styles";
import { CLASS_REASONS, OTHER_REASON } from "@/lib/hours/reasons";

/*
 * "Motivo" of a class that does not happen: the list of the academy, and a detail for "Otro
 * motivo" (L79). No artboard: the reason select of the athlete's status screens (S10).
 */

export const REASON_PLACEHOLDER = "Selecciona un motivo";
export const DETAIL_LABEL = "¿Cuál es el motivo?";
export const DETAIL_HINT = "Se lee dentro de la app, no en el aviso del celular.";

export function ReasonField({
  id,
  required,
  hint,
  error,
  maxLength,
  onChange,
}: {
  id: string;
  required: boolean;
  hint?: string;
  error?: string;
  maxLength: number;
  /** The text to save, empty while nothing is chosen. */
  onChange: (reason: string) => void;
}) {
  const [choice, setChoice] = useState("");
  const [detail, setDetail] = useState("");
  const detailId = `${id}-detail`;

  function handleChoice(next: string) {
    setChoice(next);
    setDetail("");
    onChange(next);
  }

  function handleDetail(next: string) {
    setDetail(next);
    onChange(next.trim() || OTHER_REASON);
  }

  return (
    <>
      <Field id={id} label="Motivo" required={required} hint={hint} error={error} announceError>
        <SelectControl
          {...controlA11y(id, { error, hint: Boolean(hint), required })}
          value={choice}
          onChange={(event) => handleChoice(event.target.value)}
        >
          <option value="">{REASON_PLACEHOLDER}</option>
          {[...CLASS_REASONS, OTHER_REASON].map((reason) => (
            <option key={reason}>{reason}</option>
          ))}
        </SelectControl>
      </Field>
      {choice === OTHER_REASON ? (
        <Field id={detailId} label={DETAIL_LABEL} required={false} hint={DETAIL_HINT}>
          <input
            {...controlA11y(detailId, { hint: true })}
            type="text"
            autoComplete="off"
            maxLength={maxLength}
            className={fieldControl}
            value={detail}
            onChange={(event) => handleDetail(event.target.value)}
          />
        </Field>
      ) : null}
    </>
  );
}
