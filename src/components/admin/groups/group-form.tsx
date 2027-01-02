"use client";

import { cn } from "cn";
import Link from "@/components/navigation/app-link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";

import {
  BusyButton,
  ErrorSummary,
  Field,
  FieldGrid,
  FormActions,
  SelectControl,
  ServerAlert,
} from "@/components/admin/athletes/form-parts";
import {
  fieldControl,
  pageTitle,
  secondaryButton,
  sectionCard,
} from "@/components/admin/athletes/styles";
import { AffectedDialog } from "@/components/admin/hours/confirmed-change";
import type { CoachOption, Group } from "@/lib/groups/groups";
import {
  GROUPS_PATH,
  type GroupErrorKey,
  type GroupFieldErrors,
  type GroupFormValues,
  type SaveGroupAction,
  type SaveGroupActionResult,
  dayHref,
  groupFieldErrors,
  parseGroupForm,
  slotErrorKey,
} from "@/lib/groups/schema";
import type { Affected, Confirmation } from "@/lib/hours/hours";
import { type DisciplineOption, asksModality, changeGroupDiscipline, toGroupLevelValues } from "@/lib/training/scope";

import { LevelsField } from "./levels-field";
import { SlotsField, slotFieldLabel } from "./slots-field";

/*
 * "Admin · movil|tablet|escritorio · grupo nuevo", used for creating and editing. ADR
 * overrides: the levels are asked (ADR-0010), as many as train at those hours (L84), except
 * in Porras, which has none (L65); only active disciplines are offered, a group has one or more weekdays with start
 * and end time, and there is no room (ADR-0036). The designed "Choque" note is not shown:
 * a coach leading several levels at the same time is normal at the academy (L65).
 *
 * Validation runs here with the same schema as the server, which stays the source of
 * truth.
 */

export const NEW_TITLE = "Nuevo grupo";
export const EDIT_TITLE = "Editar grupo";
export const SERVER_ERROR = "No pudimos guardar el grupo. Inténtalo de nuevo.";

type TextField = Exclude<keyof GroupFormValues, "levels" | "slots">;

const FIELD_LABEL: Record<TextField | "levels", string> = {
  name: "Nombre del grupo",
  disciplineId: "Disciplina",
  coachId: "Entrenador",
  levels: "Niveles",
};

function initialValues(group: Group | null, coaches: CoachOption[]): GroupFormValues {
  return {
    name: group?.name ?? "",
    disciplineId: group?.disciplineId ?? "",
    levels: group ? toGroupLevelValues(group) : [],
    // A coach who is no longer active is not an option: the admin has to pick another.
    coachId: coaches.some((coach) => coach.id === group?.coachId) ? (group?.coachId ?? "") : "",
    slots: group?.slots.map((slot) => ({ ...slot })) ?? [],
  };
}

/** Errors in the order of the form, with the name of each field, for the summary. */
function summaryOf(errors: GroupFieldErrors, slots: GroupFormValues["slots"]) {
  const fields = (Object.keys(FIELD_LABEL) as Array<keyof typeof FIELD_LABEL>).map(
    (field): [GroupErrorKey, string] => [field, FIELD_LABEL[field]],
  );
  const times = slots.flatMap((slot, index) =>
    (["startsAt", "endsAt"] as const).map((time): [GroupErrorKey, string] => [
      slotErrorKey(index, time),
      slotFieldLabel(slot.weekday, time),
    ]),
  );
  return [...fields, ["slots", "Días"] as [GroupErrorKey, string], ...times].filter(([key]) => errors[key]);
}

export function GroupForm({
  group,
  disciplines,
  coaches,
  action,
}: {
  /** The group being edited, or null when creating one. */
  group: Group | null;
  disciplines: DisciplineOption[];
  /** Active coaches. */
  coaches: CoachOption[];
  action: SaveGroupAction;
}) {
  const [values, setValues] = useState(() => initialValues(group, coaches));
  const [errors, setErrors] = useState<GroupFieldErrors>({});
  const [submits, setSubmits] = useState(0);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [affected, setAffected] = useState<Affected | null>(null);

  const router = useRouter();
  const baseId = useId();
  const idOf = (key: GroupErrorKey) => `${baseId}-${key.replaceAll(".", "-")}`;

  function clearError(key: GroupErrorKey) {
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }));
  }

  function update(field: TextField, value: string) {
    setValues((current) =>
      field === "disciplineId" ? changeGroupDiscipline(current, value, disciplines) : { ...current, [field]: value },
    );
    clearError(field);
  }

  function updateLevels(levels: string[]) {
    setValues((current) => ({ ...current, levels }));
    clearError("levels");
  }

  function updateSlots(slots: GroupFormValues["slots"], changed: GroupErrorKey | null) {
    setValues((current) => ({ ...current, slots }));
    if (changed) {
      clearError(changed);
      return;
    }
    // Slot errors are keyed by position, and adding or removing a day moves them.
    setErrors((current) =>
      Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith("slots"))),
    );
  }

  function showErrors(fieldErrors: GroupFieldErrors) {
    setErrors(fieldErrors);
    setSubmits((count) => count + 1);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void save(null);
  }

  async function save(confirmation: Confirmation | null) {
    if (pending) return;
    setServerError(null);

    const parsed = parseGroupForm(values);
    if (!parsed.success) {
      showErrors(groupFieldErrors(parsed.error));
      return;
    }
    setErrors({});

    setPending(true);
    let result: SaveGroupActionResult;
    try {
      result = await action(values, confirmation);
    } catch {
      result = { status: "error" };
    }
    setPending(false);

    if (result.status === "confirm") return setAffected(result.affected);
    setAffected(null);
    if (result.status === "invalid") return showErrors(result.fieldErrors);
    if (result.status === "error") return setServerError(result.message ?? SERVER_ERROR);

    // Back to the first day of the group, where the admin sees what she just saved.
    router.push(dayHref(parsed.data.slots[0].weekday));
    // Next keeps visited routes alive (Activity): without a reset, "Nuevo grupo" would
    // reopen with the previous values.
    setSubmits(0);
    if (group === null) setValues(initialValues(null, coaches));
  }

  const summary = summaryOf(errors, values.slots).map(([key, label]) => ({
    href: `#${idOf(key)}`,
    text: `${label}: ${errors[key]}`,
  }));

  const select = (field: TextField, placeholder: string, options: Array<[string, string]>) => (
    <Field id={idOf(field)} label={FIELD_LABEL[field]} required error={errors[field]}>
      <SelectControl
        id={idOf(field)}
        value={values[field]}
        onChange={(event) => update(field, event.target.value)}
        aria-required="true"
        aria-invalid={errors[field] ? true : undefined}
        aria-describedby={errors[field] ? `${idOf(field)}-error` : undefined}
      >
        <option value="">{placeholder}</option>
        {options.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </SelectControl>
    </Field>
  );

  const title = group ? EDIT_TITLE : NEW_TITLE;

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      aria-label={title}
      className={cn(sectionCard, "flex flex-col gap-6")}
    >
      <h2 className={cn(pageTitle, "text-[1.5rem] md:text-[1.75rem]")}>{title}</h2>

      <ErrorSummary id={`${baseId}-summary`} items={summary} version={submits} />
      <ServerAlert message={serverError} />

      <FieldGrid>
        <Field id={idOf("name")} label={FIELD_LABEL.name} required error={errors.name}>
          <input
            id={idOf("name")}
            type="text"
            autoComplete="off"
            placeholder="Escribe el nombre"
            value={values.name}
            onChange={(event) => update("name", event.target.value)}
            aria-required="true"
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? `${idOf("name")}-error` : undefined}
            className={fieldControl}
          />
        </Field>
        {select("disciplineId", "Elige la disciplina", disciplines.map(({ id, name }) => [id, name]))}
        {select("coachId", "Elige el entrenador", coaches.map(({ id, name }) => [id, name]))}
        {asksModality(disciplines, values.disciplineId) ? (
          <LevelsField
            id={idOf("levels")}
            label={FIELD_LABEL.levels}
            values={values.levels}
            error={errors.levels}
            onChange={updateLevels}
          />
        ) : null}
      </FieldGrid>
      <SlotsField slots={values.slots} errors={errors} idOf={idOf} onChange={updateSlots} />

      <FormActions>
        <BusyButton pending={pending}>Guardar grupo</BusyButton>
        <Link href={GROUPS_PATH} className={cn(secondaryButton, "w-full md:w-auto")}>
          Cancelar
        </Link>
      </FormActions>
      {affected ? (
        <AffectedDialog
          affected={affected}
          pending={pending}
          onConfirm={() => void save({ classIds: affected.classes.map(({ id }) => id), makeup: null })}
          onClose={() => setAffected(null)}
        />
      ) : null}
    </form>
  );
}
