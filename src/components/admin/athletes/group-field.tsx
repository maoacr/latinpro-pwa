"use client";

import { type GroupOption, type TrainingScope, sameScope } from "@/lib/groups/options";
import { scheduleLabel } from "@/lib/groups/week";

import { Field, SelectControl } from "./form-parts";
import { rowMeta } from "./styles";

/*
 * "Grupo" of an athlete (P5; ADR-0010, ADR-0037 L59): the groups of her discipline,
 * modality and level, each with its schedule. The field is not in the "deportista crear"
 * artboard: it follows its designed selects. The hint says what a missing group means.
 */

export const NO_GROUP_HINT = "Sin grupo, el sistema no puede calcular su primer cobro si entra después de los días de pago.";
export const NO_GROUPS_HINT = "Aún no hay grupos de esta disciplina, modalidad y nivel. Puedes asignarlo después en su perfil.";

export function GroupField({
  id,
  groups,
  scope,
  value,
  onChange,
  required,
  error,
}: {
  id: string;
  groups: readonly GroupOption[];
  scope: TrainingScope;
  value: string;
  onChange: (groupId: string) => void;
  required: boolean;
  error?: string;
}) {
  const options = groups.filter((group) => sameScope(group, scope));
  const hint = options.length === 0 ? NO_GROUPS_HINT : value === "" ? NO_GROUP_HINT : null;
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ");
  return (
    <Field id={id} label="Grupo" required={required} error={error}>
      <SelectControl
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-required={required || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
      >
        <option value="">Elige el grupo</option>
        {options.map((group) => (
          <option key={group.id} value={group.id}>
            {[group.name, scheduleLabel(group.slots)].filter(Boolean).join(" · ")}
          </option>
        ))}
      </SelectControl>
      {hint ? (
        <p id={`${id}-hint`} className={rowMeta}>
          {hint}
        </p>
      ) : null}
    </Field>
  );
}
