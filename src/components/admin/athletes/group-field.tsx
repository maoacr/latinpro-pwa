"use client";

import { type GroupOption, type TrainingScope, groupAdmits } from "@/lib/groups/options";
import { scheduleLabel } from "@/lib/groups/week";

import { Field, SelectControl, controlA11y } from "./form-parts";

/*
 * "Grupo" of an athlete (P5; ADR-0010, ADR-0037 L59): the groups that admit her discipline,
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
  const options = groups.filter((group) => groupAdmits(group, scope));
  const hint = options.length === 0 ? NO_GROUPS_HINT : value === "" ? NO_GROUP_HINT : null;
  return (
    <Field id={id} label="Grupo" required={required} hint={hint} error={error}>
      <SelectControl
        {...controlA11y(id, { error, hint: hint !== null, required })}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">Elige el grupo</option>
        {options.map((group) => (
          <option key={group.id} value={group.id}>
            {[group.name, scheduleLabel(group.slots)].filter(Boolean).join(" · ")}
          </option>
        ))}
      </SelectControl>
    </Field>
  );
}
