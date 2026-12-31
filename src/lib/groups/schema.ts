import { z } from "zod";

import { UUID } from "@/lib/athletes/schema";
import type { Affected, Confirmation } from "@/lib/hours/hours";
import { GROUP_LEVEL_OPTIONS, type ModalityAndLevel, levelLabel, toGroupLevels } from "@/lib/training/scope";

import { athleteCount } from "./blocks";
import { type Slot, type Weekday, compareSlots, isWeekday, slotsOverlap } from "./week";

/*
 * Group form ("Admin · … · grupo nuevo"; ADR-0008, ADR-0010, ADR-0036).
 *
 * The artboard asks for name, discipline, coach, day and start time. The ADRs add
 * the levels it admits, one or more (L84), more than one weekday and the end time, and
 * remove the room. Shared by the client form (inline validation)
 * and the server action (the source of truth).
 */

export const GROUPS_PATH = "/admin/horarios";
export const NEW_GROUP_PATH = `${GROUPS_PATH}/nuevo`;
export const groupPath = (id: string) => `${GROUPS_PATH}/${id}`;

/** The coach's own schedule. */
export const AGENDA_PATH = "/entrenador/agenda";
export const DAY_PARAM = "dia";

/** The day view of `weekday`, in the admin's schedule unless another one is given. */
export const dayHref = (weekday: Weekday, path: string = GROUPS_PATH) => `${path}?${DAY_PARAM}=${weekday}`;

/** Day asked for in the address, or `fallback` when it is missing or not a day. */
export function parseDay(value: string | string[] | undefined, fallback: Weekday): Weekday {
  const day = Number(Array.isArray(value) ? value[0] : value);
  return isWeekday(day) ? day : fallback;
}

export const GROUP_NAME_MAX = 60;

export const GROUP_MESSAGES = {
  nameRequired: "Escribe el nombre del grupo.",
  nameTooLong: `Escribe máximo ${GROUP_NAME_MAX} caracteres.`,
  disciplineRequired: "Elige la disciplina.",
  disciplineInactive: "Elige una disciplina activa.",
  levelsRequired: "Elige al menos un nivel.",
  coachRequired: "Elige el entrenador.",
  coachInactive: "Elige un entrenador activo.",
  slotsRequired: "Elige al menos un día.",
  startRequired: "Escribe la hora de inicio.",
  endRequired: "Escribe la hora de fin.",
  endAfterStart: "La hora de fin debe ser después de la hora de inicio.",
  slotsOverlap: "Este horario se cruza con otro del mismo grupo.",
  outsideHours: "La academia no abre a esa hora. Revisa el horario general.",
  notFound: "Este grupo ya no existe.",
} as const;

/** Raw slot of the form: the times come from `<input type="time">`. */
export type SlotFormValues = { weekday: number; startsAt: string; endsAt: string };

export type GroupFormValues = {
  name: string;
  disciplineId: string;
  /** Values of GROUP_LEVEL_OPTIONS. */
  levels: string[];
  coachId: string;
  slots: SlotFormValues[];
};

type SlotTime = "startsAt" | "endsAt";

/** Error key: a field of the form, or a time of the slot at that position. */
export type GroupErrorKey = keyof GroupFormValues | `slots.${number}.${SlotTime}`;
export type GroupFieldErrors = Partial<Record<GroupErrorKey, string>>;

export const slotErrorKey = (index: number, time: SlotTime): GroupErrorKey => `slots.${index}.${time}`;

/** "HH:MM"; browsers may send seconds, which a schedule does not use. */
const time = (requiredMessage: string) =>
  z
    .string({ error: requiredMessage })
    .regex(/^([01]\d|2[0-3]):[0-5]\d(:\d{2})?$/, { error: requiredMessage })
    .transform((value) => value.slice(0, 5));

const slotSchema = z
  .object({
    weekday: z.number().refine(isWeekday, { error: GROUP_MESSAGES.slotsRequired }),
    startsAt: time(GROUP_MESSAGES.startRequired),
    endsAt: time(GROUP_MESSAGES.endRequired),
  })
  .refine((slot) => slot.startsAt < slot.endsAt, {
    error: GROUP_MESSAGES.endAfterStart,
    path: ["endsAt"],
  });

const LEVEL_VALUES = GROUP_LEVEL_OPTIONS.map(({ value }) => value);

const groupSchema = z
  .object({
    name: z
      .string({ error: GROUP_MESSAGES.nameRequired })
      .trim()
      .min(1, { error: GROUP_MESSAGES.nameRequired })
      .max(GROUP_NAME_MAX, { error: GROUP_MESSAGES.nameTooLong }),
    disciplineId: z.string().regex(UUID, { error: GROUP_MESSAGES.disciplineRequired }),
    levels: z
      .array(z.enum(LEVEL_VALUES, { error: GROUP_MESSAGES.levelsRequired }), { error: GROUP_MESSAGES.levelsRequired })
      .min(1, { error: GROUP_MESSAGES.levelsRequired }),
    coachId: z.string().regex(UUID, { error: GROUP_MESSAGES.coachRequired }),
    slots: z
      .array(slotSchema, { error: GROUP_MESSAGES.slotsRequired })
      .min(1, { error: GROUP_MESSAGES.slotsRequired })
      .superRefine((slots, ctx) => {
        slots.forEach((slot, index) => {
          if (slots.slice(0, index).some((other) => slotsOverlap(other as Slot, slot as Slot))) {
            ctx.addIssue({ code: "custom", path: [index, "startsAt"], message: GROUP_MESSAGES.slotsOverlap });
          }
        });
      }),
  })
  .transform((value) => ({
    ...value,
    ...toGroupLevels(value.levels),
    slots: (value.slots as Slot[]).toSorted(compareSlots),
  }));

export type GroupInput = z.output<typeof groupSchema>;

export function parseGroupForm(values: unknown) {
  return groupSchema.safeParse(values);
}

/** First message per field; the ones of a slot are keyed by its position and time. */
export function groupFieldErrors(error: z.ZodError): GroupFieldErrors {
  const errors: GroupFieldErrors = {};
  for (const issue of error.issues) {
    const [field, index, slotTime] = issue.path;
    const key = (
      slotTime === "startsAt" || slotTime === "endsAt" ? `slots.${String(index)}.${slotTime}` : field
    ) as GroupErrorKey;
    errors[key] ??= issue.message;
  }
  return errors;
}

/** The hours of those weekdays do not fit in the ones of the academy (ADR-0010). */
export function outsideHoursErrors(slots: readonly SlotFormValues[], weekdays: readonly number[]): GroupFieldErrors {
  return Object.fromEntries(
    slots.flatMap(({ weekday }, index) =>
      weekdays.includes(weekday) ? [[slotErrorKey(index, "startsAt"), GROUP_MESSAGES.outsideHours]] : [],
    ),
  );
}

/** A level taken away that still has active athletes in the group (L84). */
export type LevelInUse = ModalityAndLevel & { athletes: number };

/** "En este grupo hay 2 deportistas de Nivel 3 y 1 de Recreativo. Pásalas a otro grupo…" */
export function levelInUseMessage(levels: readonly LevelInUse[]): string {
  const [first, ...rest] = levels.map((item) => ({ count: item.athletes, label: levelLabel(item) }));
  const counts = [
    `${athleteCount(first.count)} de ${first.label}`,
    ...rest.map(({ count, label }) => `${count} de ${label}`),
  ];
  const list = counts.length > 1 ? `${counts.slice(0, -1).join(", ")} y ${counts[counts.length - 1]}` : counts[0];
  const one = levels.length === 1 && first.count === 1;
  return `En este grupo hay ${list}. ${one ? "Pásala" : "Pásalas"} a otro grupo antes de quitar ${levels.length === 1 ? "ese nivel" : "esos niveles"}.`;
}

/** Outcomes of the server actions, shaped to what the screens render. */
export type SaveGroupActionResult =
  | { status: "saved" }
  /** It takes the hour of booked classes: nothing is saved until the admin confirms (ADR-0038). */
  | { status: "confirm"; affected: Affected }
  | { status: "invalid"; fieldErrors: GroupFieldErrors }
  | { status: "error"; message?: string };

export type SaveGroupAction = (
  values: GroupFormValues,
  confirmation: Confirmation | null,
) => Promise<SaveGroupActionResult>;

export type DeleteGroupResult = { status: "deleted" | "not-found" | "forbidden" | "error" };
export type DeleteGroupAction = () => Promise<DeleteGroupResult>;
