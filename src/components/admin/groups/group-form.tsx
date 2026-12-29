"use client";

import { cn } from "cn";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";

import {
  BusyButton,
  ErrorSummary,
  Field,
  SelectControl,
  ServerAlert,
} from "@/components/admin/athletes/form-parts";
import {
  fieldControl,
  pageTitle,
  secondaryButton,
  sectionCard,
  warningNote,
} from "@/components/admin/athletes/styles";
import type { DisciplineOption } from "@/lib/athletes/list";
import { type BusySlot, coachBusyAt } from "@/lib/groups/clashes";
import type { CoachOption, Group } from "@/lib/groups/groups";
import {
  GROUPS_PATH,
  type GroupErrorKey,
  type GroupFieldErrors,
  type GroupFormValues,
  LEVELS,
  MODALITIES,
  MODALITY_LABEL,
  type SaveGroupAction,
  type SaveGroupActionResult,
  dayHref,
  groupFieldErrors,
  parseGroupForm,
  slotErrorKey,
} from "@/lib/groups/schema";
import { type Slot, weekdayName } from "@/lib/groups/week";

import { SlotsField, slotFieldLabel } from "./slots-field";

/*
 * "Admin · movil|tablet|escritorio · grupo nuevo", used for creating and editing. ADR
 * overrides: modality and level are asked (ADR-0010), only active disciplines are offered
 * (Porras is phase 2, ADR-0023), a group has one or more weekdays with start and end
 * time, and there is no room (ADR-0036), so the designed "Choque" note is about the
 * coach. It warns and does not block "Guardar grupo" (brief §6.5).
 *
 * Validation runs here with the same schema as the server, which stays the source of
 * truth.
 */

export const NEW_TITLE = "Nuevo grupo";
export const EDIT_TITLE = "Editar grupo";
export const SERVER_ERROR = "No pudimos guardar el grupo. Inténtalo de nuevo.";

type TextField = Exclude<keyof GroupFormValues, "slots">;

const FIELD_LABEL: Record<TextField, string> = {
  name: "Nombre del grupo",
  disciplineId: "Disciplina",
  modality: "Modalidad",
  level: "Nivel",
  coachId: "Entrenador",
};

function initialValues(group: Group | null, coaches: CoachOption[]): GroupFormValues {
  return {
    name: group?.name ?? "",
    disciplineId: group?.disciplineId ?? "",
    modality: group?.modality ?? "",
    level: group?.level ? String(group.level) : "",
    // A coach who is no longer active is not an option: the admin has to pick another.
    coachId: coaches.some((coach) => coach.id === group?.coachId) ? (group?.coachId ?? "") : "",
    slots: group?.slots.map((slot) => ({ ...slot })) ?? [],
  };
}

/** Errors in the order of the form, with the name of each field, for the summary. */
function summaryOf(errors: GroupFieldErrors, slots: GroupFormValues["slots"]) {
  const fields = (Object.keys(FIELD_LABEL) as TextField[]).map(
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

/** Warns, while the admin edits, that the coach already has a class at that time. */
function ClashWarning({
  values,
  coaches,
  busy,
}: {
  values: GroupFormValues;
  coaches: CoachOption[];
  busy: readonly BusySlot[];
}) {
  const coach = coaches.find(({ id }) => id === values.coachId);
  const complete = values.slots.filter(
    ({ startsAt, endsAt }) => startsAt !== "" && endsAt !== "" && startsAt < endsAt,
  ) as Slot[];
  const clashes = coach ? coachBusyAt(coach.id, complete, busy) : [];

  // The live region is always there, so a screen reader announces a clash when it appears.
  return (
    <div role="status" className="flex flex-col gap-4">
      {clashes.map(({ weekday, time }) => (
        <p key={`${weekday}-${time}`} className={cn(warningNote, "m-0")}>
          Choque: {coach?.name} tiene otra clase a las {time} el {weekdayName(weekday).toLowerCase()}. Revisa la
          hora o el entrenador.
        </p>
      ))}
    </div>
  );
}

export function GroupForm({
  group,
  disciplines,
  coaches,
  busy,
  action,
}: {
  /** The group being edited, or null when creating one. */
  group: Group | null;
  disciplines: DisciplineOption[];
  /** Active coaches. */
  coaches: CoachOption[];
  /** Slots the coaches already have in other groups, for the clash warning. */
  busy: readonly BusySlot[];
  action: SaveGroupAction;
}) {
  const [values, setValues] = useState(() => initialValues(group, coaches));
  const [errors, setErrors] = useState<GroupFieldErrors>({});
  const [submits, setSubmits] = useState(0);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const router = useRouter();
  const baseId = useId();
  const idOf = (key: GroupErrorKey) => `${baseId}-${key.replaceAll(".", "-")}`;

  function clearError(key: GroupErrorKey) {
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }));
  }

  function update(field: TextField, value: string) {
    setValues((current) => {
      const next = { ...current, [field]: value };
      // The level belongs to the modality: a stale one would be submitted unseen.
      if (field === "modality" && value !== "competitive") next.level = "";
      return next;
    });
    clearError(field);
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

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
      result = await action(values);
    } catch {
      result = { status: "error" };
    }
    setPending(false);

    if (result.status === "invalid") return showErrors(result.fieldErrors);
    if (result.status === "error") return setServerError(result.message ?? SERVER_ERROR);

    // Back to the first day of the group, where the admin sees what she just saved.
    router.push(dayHref(parsed.data.slots[0].weekday));
    // Next keeps visited routes alive (Activity): without a reset, "Nuevo grupo" would
    // reopen with the previous values.
    setSubmits(0);
    if (group === null) setValues(initialValues(null, coaches));
  }

  const competitive = values.modality === "competitive";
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
      {select("modality", "Elige la modalidad", MODALITIES.map((value) => [value, MODALITY_LABEL[value]]))}
      {competitive
        ? select("level", "Elige el nivel", LEVELS.map((level) => [String(level), `Nivel ${level}`]))
        : null}
      {select("coachId", "Elige el entrenador", coaches.map(({ id, name }) => [id, name]))}
      <SlotsField slots={values.slots} errors={errors} idOf={idOf} onChange={updateSlots} />
      <ClashWarning values={values} coaches={coaches} busy={busy} />

      <div className="flex flex-col gap-4 md:flex-row">
        <BusyButton pending={pending}>Guardar grupo</BusyButton>
        <Link href={GROUPS_PATH} className={cn(secondaryButton, "w-full md:w-auto")}>
          Cancelar
        </Link>
      </div>
    </form>
  );
}
