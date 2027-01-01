import { DOC_TYPE_NAME, type DocType } from "@/lib/accounts/doc-types";
import { STATUS_LABEL } from "@/lib/athletes/profile-schema";

import { type Describer, type Sentence, changeLine, line } from "./lines";
import { type AuditChange, type Fields, after, before, row } from "./step";
import { type AuditContext, type Format, day, level, name, personName, text, yesNo } from "./values";

/*
 * Words of the accounts. What the log keeps of a person is little on purpose (ADR-0035): of her
 * contact, family and health, only which fields changed. The reason of a status is not written
 * here: it can be an injury, and the profile shows it while it counts.
 */

const isFields = (value: unknown): value is Fields => typeof value === "object" && value !== null && !Array.isArray(value);

const status: Format = (value) => STATUS_LABEL[value as keyof typeof STATUS_LABEL] ?? null;
const docType: Format = (value) => DOC_TYPE_NAME[value as DocType] ?? null;

const roleOf = ({ action }: AuditChange) => action.split(".")[0];

/** "de deportista": whose account it is, also when it does not exist any more. */
const ACCOUNT_OF: Record<string, string> = { athlete: "de deportista", coach: "de entrenador", admin: "de admin" };

type AccountSentence = { did: string; lines?: (change: AuditChange, context: AuditContext) => Sentence["lines"] };

const names = ({ details }: AuditChange) => [
  changeLine(
    "Nombre",
    isFields(details.old) ? personName(details.old) : null,
    isFields(details.new) ? personName(details.new) : null,
  ),
];

/** Only an athlete has three states; a coach or an admin is in or out. */
const statusTo = (next: string) => (change: AuditChange, context: AuditContext) =>
  roleOf(change) === "athlete"
    ? [changeLine("Estado", status(change.details.previous_status, context), status(next, context))]
    : [];

/** By the last part of the action: "athlete.retired", "coach.retired" and "admin.retired" say the same. */
const ACCOUNT: Record<string, AccountSentence> = {
  created: {
    did: "creó una cuenta",
    lines: ({ details }, context) => [
      line("Usuario", text(details.username, context)),
      line(
        "Nivel",
        (Array.isArray(details.enrollments) ? details.enrollments : [])
          .map((enrollment) => (isFields(enrollment) ? level(enrollment, context) : null))
          .filter(Boolean)
          .join(", ") || null,
      ),
      line("Grupo", name(details.group_id, context)),
    ],
  },
  updated: {
    did: "cambió los datos de la cuenta",
    lines: (change, context) => {
      const adult = (value: unknown) => (isFields(value) && typeof value.is_minor === "boolean" ? yesNo(!value.is_minor, context) : null);
      return [...names(change), changeLine("Es adulta", adult(change.details.old), adult(change.details.new))];
    },
  },
  names_updated: { did: "cambió el nombre", lines: names },
  enrollment_added: {
    did: "agregó una modalidad",
    lines: ({ details }, context) => [line("Nivel", level(details, context))],
  },
  enrollment_changed: {
    did: "cambió el nivel",
    lines: ({ details }, context) => {
      const levelOf = (value: unknown) =>
        isFields(value) ? level({ discipline_id: details.discipline_id, ...value }, context) : null;
      return [
        changeLine("Nivel", levelOf(details.old), levelOf(details.new)),
        line("Desde", day(details.effective_from, context)),
      ];
    },
  },
  inactivated: { did: "desactivó una cuenta", lines: statusTo("inactive") },
  retired: { did: "dio de baja una cuenta", lines: statusTo("retired") },
  reactivated: { did: "reactivó una cuenta", lines: statusTo("active") },
  deleted: {
    did: "eliminó una cuenta",
    lines: ({ details }, context) => [line("Usuario", text(details.username, context))],
  },
  document_corrected: {
    did: "corrigió un documento de identidad",
    lines: ({ details }, context) => [
      changeLine("Tipo", docType(details.previous_type, context), docType(details.type, context)),
      // The number is the password: the log never has it.
      line("Número", details.number_changed === true ? "cambió" : null),
    ],
  },
  unlocked: { did: "desbloqueó una cuenta" },
  photo_set: { did: "cambió la foto" },
  photo_removed: { did: "quitó la foto" },
};

export const accounts: Describer = ([change], context) => {
  const known = ACCOUNT[change.action.split(".")[1]];
  const did = known?.did ?? "cambió una cuenta";
  return {
    did: did.endsWith("una cuenta") ? [did, ACCOUNT_OF[roleOf(change)]].filter(Boolean).join(" ") : did,
    person: change.entityId,
    lines: known?.lines?.(change, context),
  };
};

/* -- Contact, family and health: which fields, never what they say ----------------------- */

const FIELD_NAME: Record<string, string> = {
  birth_date: "fecha de nacimiento",
  phone: "celular",
  address: "dirección",
  neighborhood: "barrio",
  city: "ciudad",
  emergency_name: "nombre",
  emergency_phone: "celular",
  full_name: "nombre",
  doc_type: "tipo de documento",
  doc_number: "número de documento",
  relationship: "parentesco",
  eps: "EPS",
  blood_type: "tipo de sangre",
  allergies: "alergias",
  injuries: "lesiones",
  medical_conditions: "condiciones médicas",
  // The open text of before L104.
  conditions: "condiciones o lesiones",
  medications: "medicamentos",
};

const LIST = new Intl.ListFormat("es", { type: "conjunction" });

function changedFields({ details }: AuditChange, only: (field: string) => boolean = () => true): string | null {
  const fields = Array.isArray(details.fields) ? details.fields.filter((field) => typeof field === "string") : [];
  const known = [...new Set(fields.filter(only).flatMap((field) => FIELD_NAME[field] ?? []))];
  return known.length ? LIST.format(known) : null;
}

const isEmergency = (field: string) => field.startsWith("emergency_");

const GUARDIAN: Record<string, string> = {
  "guardian.added": "se agregó",
  "guardian.removed": "se quitó",
  "guardian.main_changed": "ahora es otra persona",
};

/** Only asked for, or taken back: nothing of hers changed. */
const GUARDIAN_CHANGE: Record<string, string> = {
  "guardian.change_requested": "pidió cambiar el acudiente principal",
  "guardian.change_cancelled": "canceló el cambio de acudiente principal",
};

export const personalData: Describer = (changes) => ({
  did: GUARDIAN_CHANGE[changes[0].action] ?? "cambió datos personales",
  person: changes[0].entityId,
  lines: changes.flatMap((change) => {
    if (change.action in GUARDIAN_CHANGE) return [];
    if (change.action === "health_data.updated") return [line("Salud", changedFields(change))];
    if (change.action.startsWith("guardian.")) return [line(change.details.primary === true ? "Acudiente principal" : "Otro acudiente", GUARDIAN[change.action] ?? changedFields(change))];
    return [
      line("Contacto", changedFields(change, (field) => !isEmergency(field))),
      line("Contacto de emergencia", changedFields(change, isEmergency)),
    ];
  }),
});

/* -- What she trains --------------------------------------------------------------------- */

export const levels: Describer = (changes, context) => {
  const applied = changes.find(({ action }) => action === "level.scheduled_applied");
  const cancelled = changes.find(({ action }) => action === "level.scheduled_cancelled");
  const change = applied ?? cancelled ?? changes.find(({ entity }) => entity === "enrollments") ?? changes[0];
  const levelOf = (fields: Fields | null) => fields && level(fields, context);
  const { athlete_id: athlete, enrollment_id: enrollment } = row(change);
  const person = cancelled ? cancelled.entityId : (change.details.athlete_id ?? athlete ?? enrollment);
  if (cancelled) {
    return {
      did: "canceló un cambio de nivel programado",
      person,
      lines: [line("Nivel", levelOf(change.details)), line("Desde", day(change.details.effective_from, context))],
    };
  }
  return {
    did: applied
      ? "aplicó un cambio de nivel programado"
      : ({ insert: "agregó un nivel", delete: "quitó un nivel" }[change.action] ?? "cambió el nivel"),
    person,
    lines: [
      before(change) && after(change)
        ? changeLine("Nivel", levelOf(before(change)), levelOf(after(change)))
        : line("Nivel", levelOf(row(change))),
    ],
  };
};

/** Her group: the one she leaves is closed or deleted, and the new one starts. */
export const memberships: Describer = (changes, context) => {
  const left = changes.filter(({ action }) => action !== "insert");
  const joined = changes.filter(({ action }) => action === "insert");
  const groups = (items: readonly AuditChange[]) =>
    [...new Set(items.map((item) => name(row(item).group_id, context)))].filter(Boolean).join(", ") || null;
  const people = [...new Set(changes.map((item) => row(item).athlete_id))];
  return {
    did: !joined.length ? "sacó a una deportista del grupo" : left.length ? "cambió el grupo" : "asignó un grupo",
    ...(people.length === 1
      ? { person: people[0] }
      : { about: people.map((id) => name(id, context)).filter(Boolean).join(", ") }),
    lines: [
      left.length && joined.length
        ? changeLine("Grupo", groups(left), groups(joined))
        : line("Grupo", groups(joined) ?? groups(left)),
      line("Desde", joined.length ? day(row(joined[0]).from_date, context) : null),
    ],
  };
};
