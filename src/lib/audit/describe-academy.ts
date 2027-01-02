import { ATTENDANCE_STATUSES } from "@/lib/attendance/classes";
import { RULE_OPTIONS } from "@/lib/catalog/academy-rules";
import { timeRange } from "@/lib/groups/blocks";
import { timetableLabel } from "@/lib/groups/week";
import { REMINDER_OPTIONS } from "@/lib/notices/settings";

import {
  type AuditLine,
  type Describer,
  type FieldSpec,
  type Sentence,
  changeLine,
  count,
  fieldLines,
  line,
  peopleLine,
} from "./lines";
import { type AuditChange, type Fields, after, before, row } from "./step";
import { type AuditContext, type Format, classMoment, clock, day, groupLevels, month, name, number, slot, text, yesNo } from "./values";

/* Words of groups, hours, classes, attendance, documents and settings. */

/** The account of the athlete does not exist any more. */
const UNKNOWN_ATHLETE = "Cuenta eliminada";

const of = (entity: string) => (change: AuditChange) => change.entity === entity;

/* -- Weeks ------------------------------------------------------------------------------- */

/** Saving a week deletes the hours that are gone and adds the new ones; the rest has no row. */
function weekLines(changes: readonly AuditChange[]): (AuditLine | null)[] {
  const week = (action: string) =>
    timetableLabel(changes.filter((change) => change.action === action).flatMap((change) => slot(row(change)) ?? []));
  const moved = changes.filter(({ action }) => action === "update");
  return [
    line("Se quitó", week("delete")),
    line("Se agregó", week("insert")),
    line("Quedó", timetableLabel(moved.flatMap((change) => slot(row(change)) ?? []))),
  ];
}

const GROUP_FIELDS: readonly FieldSpec[] = [
  ["name", "Nombre", text],
  ["coach_id", "Entrenador", name],
];

export const groups: Describer = (changes, context) => {
  const group = changes.find(of("groups"));
  const schedule = changes.filter(of("schedules"));
  const isNew = group?.action === "insert";
  const athletes = changes.filter(of("athlete_group_memberships")).length;
  const levelsOf = (fields: Fields | null) => fields && groupLevels(fields, context);
  return {
    did: isNew ? "creó un grupo" : group?.action === "delete" ? "eliminó un grupo" : "cambió un grupo",
    about: group ? text(row(group).name, context) : name(row(changes[0]).group_id, context),
    lines: [
      ...(group ? fieldLines(group, group.action === "update" ? GROUP_FIELDS : GROUP_FIELDS.slice(1), context) : []),
      group ? changeLineOrValue("Nivel", group, levelsOf) : null,
      ...(group && group.action !== "update"
        ? [line("Horario", timetableLabel(schedule.flatMap((change) => slot(row(change)) ?? [])))]
        : weekLines(schedule)),
      line("Quedaron sin grupo", athletes ? count(athletes, "deportista", "deportistas") : null),
    ],
  };
};

function changeLineOrValue(label: string, change: AuditChange, write: (fields: Fields | null) => string | null) {
  return change.action === "update"
    ? changeLine(label, write(before(change)), write(after(change)))
    : line(label, write(row(change)));
}

const ACADEMY = "La academia";

export const hours: Describer = (changes) => {
  const week = changes.filter(of("weekly_hours"));
  const without = changes.find(of("coaches_without_personalized"));
  const coach = without?.entityId ?? (week.length ? row(week[0]).coach_id : null);
  return {
    did: "cambió el horario",
    ...(coach ? { person: coach } : { about: ACADEMY }),
    lines: [
      ...weekLines(week),
      line("Clases personalizadas", without ? (without.action === "insert" ? "no da" : "vuelve a dar") : null),
    ],
  };
};

/* -- Closures ---------------------------------------------------------------------------- */

const hoursOf = ({ starts_at: startsAt, ends_at: endsAt }: Fields) =>
  startsAt && endsAt ? timeRange({ startsAt: clock(startsAt), endsAt: clock(endsAt) }) : "todo el día";

function datesOf({ from_date: from, to_date: to }: Fields, context: AuditContext): string | null {
  const [start, end] = [day(from, context), day(to, context)];
  return start === end ? start : `del ${start} al ${end}`;
}

const makeup = (fields: Fields, context: AuditContext): string =>
  !fields.makeup ? "no se repone" : (classMoment(fields.makeup_date, fields.makeup_starts_at, context) ?? "por programar");

/** A closure and the classes it takes away, or one cancelled class. */
export const closures: Describer = (changes, context) => {
  const exception = changes.find(of("hours_exceptions"));
  const classes = changes
    .filter(of("cancelled_group_classes"))
    .toSorted((a, b) => String(row(a).class_date).localeCompare(String(row(b).class_date)));
  const classLines = classes.map((change) => {
    const fields = row(change);
    const label = name(fields.group_id, context) ?? "Clase de grupo";
    const when = classMoment(fields.class_date, fields.starts_at, context);
    return line(label, when && `${when} · reposición: ${makeup(fields, context)}`);
  });
  if (!exception) {
    const [{ action }] = classes;
    return {
      did: { insert: "canceló una clase de grupo", delete: "devolvió una clase de grupo" }[action] ?? "cambió la reposición de una clase",
      lines: [...classLines, line("Motivo", action === "insert" ? text(row(classes[0]).reason, context) : null)],
    };
  }
  const fields = row(exception);
  const closed = fields.kind === "closed";
  const did = exception.action === "insert" ? "agregó" : exception.action === "delete" ? "quitó" : "cambió";
  return {
    did: `${did} ${closed ? "un cierre" : "unas horas extra"}`,
    ...(fields.coach_id ? { person: fields.coach_id } : { about: ACADEMY }),
    lines: [
      line("Fecha", datesOf(fields, context)),
      line("Horas", hoursOf(fields)),
      // The one of a coach can be private: it stays in the schedule of the coach.
      line("Motivo", fields.coach_id ? null : text(fields.reason, context)),
      ...classLines,
    ],
  };
};

/* -- Classes ----------------------------------------------------------------------------- */

const ATTENDANCE: Record<(typeof ATTENDANCE_STATUSES)[number], string> = { present: "Asiste", absent: "No asiste" };
const attended: Format = (value) => ATTENDANCE[value as keyof typeof ATTENDANCE] ?? null;

export const attendance: Describer = (changes, context) => {
  const fields = row(changes[0]);
  const marks = changes.filter(({ action }) => action === "insert");
  const corrections = changes.filter(({ action }) => action === "update");
  const removed = changes.filter(({ action }) => action === "delete");
  const athlete = (mark: AuditChange) => name(row(mark).athlete_id, context) ?? UNKNOWN_ATHLETE;
  const names = (status: string) => marks.filter((mark) => row(mark).status === status).map(athlete);
  return {
    did: marks.length ? "marcó la asistencia" : corrections.length ? "corrigió la asistencia" : "quitó la asistencia",
    about: [text(fields.group_name, context), classMoment(fields.class_date, fields.starts_at, context)].filter(Boolean).join(" · "),
    lines: [
      peopleLine("Asiste", names("present")),
      peopleLine("No asiste", names("absent")),
      ...corrections.map((change) =>
        changeLine(athlete(change), attended(before(change)?.status, context), attended(after(change)?.status, context)),
      ),
      peopleLine("Se quitó", removed.map(athlete)),
    ],
  };
};

const personalizedWhen = (fields: Fields | null, context: AuditContext) =>
  fields && classMoment(fields.class_date, fields.starts_at, context);

/** A class waits for its coach until the academy assigns her (L109). */
const coachName = ({ coach_id: coach }: Fields, context: AuditContext) => (coach ? name(coach, context) : "Sin asignar");

function personalizedSentence(change: AuditChange, context: AuditContext): Sentence & { many: string } {
  const [old, next] = [before(change), after(change)];
  const fields = row(change);
  const who = { person: fields.athlete_id };
  const when = line("Clase", personalizedWhen(fields, context));
  const coach = line("Entrenador", name(fields.coach_id, context));
  if (!old) return { ...who, did: "agendó una clase personalizada", many: "agendó clases personalizadas", lines: [when, coach] };
  if (!next) return { ...who, did: "eliminó una clase personalizada", many: "eliminó clases personalizadas", lines: [when, coach] };
  if (next.status === "cancelled" && old.status !== "cancelled") {
    return { ...who, did: "canceló una clase personalizada", many: "canceló clases personalizadas", lines: [when, coach] };
  }
  if (old.attendance !== next.attendance) {
    const mark = changeLine("Asistencia", attended(old.attendance, context), attended(next.attendance, context));
    const first = line("Asistencia", attended(next.attendance, context));
    return {
      ...who,
      did: "marcó la asistencia de una clase personalizada",
      many: "marcó la asistencia de clases personalizadas",
      lines: [when, coach, old.attendance ? mark : first],
    };
  }
  const coaches = changeLine("Entrenador", coachName(old, context), coachName(next, context));
  const isSameHour = old.class_date === next.class_date && old.starts_at === next.starts_at;
  if (isSameHour && old.coach_id !== next.coach_id) {
    const verb = !old.coach_id ? "asignó" : next.coach_id ? "cambió" : "quitó";
    return {
      ...who,
      did: `${verb} el entrenador de una clase personalizada`,
      many: `${verb} el entrenador de clases personalizadas`,
      lines: [when, coaches],
    };
  }
  return {
    ...who,
    did: "movió una clase personalizada",
    many: "movió clases personalizadas",
    lines: [
      changeLine("Clase", personalizedWhen(old, context), personalizedWhen(next, context)),
      old.coach_id === next.coach_id ? null : coaches,
    ],
  };
}

/** One class, or the ones that a closure or a coach who leaves takes away at once. */
export const personalizedClasses: Describer = (changes, context) => {
  const sentences = changes.map((change) => personalizedSentence(change, context));
  if (sentences.length === 1) return sentences[0];
  return {
    did: sentences[0].many,
    lines: changes.map((change) =>
      line(name(row(change).athlete_id, context) ?? UNKNOWN_ATHLETE, personalizedWhen(row(change), context)),
    ),
  };
};

export const credits: Describer = (changes, context) => ({
  did: "cambió créditos de clases personalizadas",
  person: changes.length === 1 ? row(changes[0]).athlete_id : null,
  lines: changes.map((change) => {
    const { athlete_id: athlete, quantity, period } = row(change);
    return line(
      changes.length === 1 ? "Créditos" : (name(athlete, context) ?? UNKNOWN_ATHLETE),
      [number(quantity, context), month(period, context)].filter(Boolean).join(" · "),
    );
  }),
});

/* -- Documents --------------------------------------------------------------------------- */

const AUDIENCE: Record<string, string> = { athlete: "Deportistas", coach: "Entrenadores" };

const REQUEST_DID: Record<string, string> = {
  "requested_document.created": "pidió un documento nuevo",
  "requested_document.renamed": "cambió el nombre de un documento",
  "requested_document.activated": "volvió a pedir un documento",
  "requested_document.deactivated": "dejó de pedir un documento",
};

export const requestedDocuments: Describer = ([{ action, details }], context) => ({
  did: REQUEST_DID[action] ?? "cambió los documentos que se piden",
  about: text(details.name, context),
  lines: [
    details.previous ? changeLine("Nombre", text(details.previous, context), text(details.name, context)) : null,
    line("A", AUDIENCE[String(details.audience)] ?? null),
  ],
});

const DOCUMENT_DID: Record<string, string> = {
  "document.uploaded": "subió un documento",
  "document.replaced": "reemplazó un documento",
  "document.deleted": "eliminó un documento",
  "person.documents_deleted": "eliminó todos los documentos",
  "documents.all_deleted": "eliminó los documentos de todos",
};

export const documents: Describer = ([{ action, entityId, details }], context) => ({
  did: DOCUMENT_DID[action] ?? "cambió un documento",
  person: entityId,
  about: AUDIENCE[String(details.audience)] ?? null,
  lines: [
    line("Documento", text(details.name, context)),
    line("Archivos", number(details.count, context)),
    line("Motivo", details.reason === "retired" ? "la cuenta quedó Retirada" : null),
  ],
});

/* -- Settings ---------------------------------------------------------------------------- */

const oneOf =
  (options: readonly { value: number; label: string }[]): Format =>
  (value, context) =>
    options.find((option) => option.value === value)?.label.toLowerCase() ?? number(value, context);

/** The settings of the academy. Any other, such as the limits of the login, is only "Otro ajuste". */
const SETTINGS: Record<string, { label: string; format: Format }> = {
  attendance_coach_days: { label: "Plazo para marcar asistencia", format: oneOf(RULE_OPTIONS.coachDays) },
  personalized_notice_hours: { label: "Aviso para una personalizada", format: oneOf(RULE_OPTIONS.noticeHours) },
  personalized_max_per_hour: { label: "Personalizadas a la misma hora", format: oneOf(RULE_OPTIONS.maxPerHour) },
  receipt_retention_months: { label: "Tiempo que se guarda un comprobante", format: oneOf(RULE_OPTIONS.retentionMonths) },
  payment_reminder_every_days: { label: "Recordatorio de pago", format: oneOf(REMINDER_OPTIONS.everyDays) },
  payment_reminder_hour: { label: "Hora del aviso de pago", format: oneOf(REMINDER_OPTIONS.hour) },
  class_reminder_lead_minutes: { label: "Recordatorio de clase", format: oneOf(REMINDER_OPTIONS.leadMinutes) },
};

function settingLine(change: AuditChange, context: AuditContext): AuditLine | null {
  if (change.entity === "payment_due_days") {
    const { from_month: from, last_day: lastDay } = row(change);
    return line(
      "Último día de pago",
      change.action === "delete" ? `ya no cambia en ${month(from, context)}` : `día ${lastDay}, desde ${month(from, context)}`,
    );
  }
  const known = SETTINGS[change.entityId ?? ""];
  if (!known) return { label: "Otro ajuste", text: "cambió" };
  return changeLine(known.label, known.format(before(change)?.value, context), known.format(after(change)?.value, context));
}

export const settings: Describer = (changes, context) => ({
  did: "cambió la configuración",
  lines: changes.map((change) => settingLine(change, context)),
});

const DISCIPLINE_FIELDS: readonly FieldSpec[] = [
  ["name", "Nombre", text],
  ["active", "Activa", yesNo],
  ["has_levels", "Con niveles", yesNo],
];

export const disciplines: Describer = ([change], context) => ({
  did: { insert: "creó una disciplina", delete: "eliminó una disciplina" }[change.action] ?? "cambió una disciplina",
  about: text(row(change).name, context),
  lines: fieldLines(change, DISCIPLINE_FIELDS, context),
});
